"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, guard, req, str, type ActionState } from "@/lib/tms/forms";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/admin/password";
import { getUserRepository } from "@/lib/leads/repository";
import { USER_ROLES, type UserRole } from "@/lib/leads/schema";
import { effectiveOwnerIds } from "@/lib/admin/owner";
import type { AdminUser } from "@/lib/leads/types";

/** ActionState + the one-time password to show on screen. */
export type UserActionState = ActionState & { password?: string; email?: string };

const isRole = (v: string): v is UserRole => (USER_ROLES as readonly string[]).includes(v);
const generate = () => randomBytes(12).toString("base64url");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OWNER_ONLY = "Doar contul principal poate modifica un cont principal sau poate desemna conturi principale.";
const LAST_OWNER = "Trebuie să rămână cel puțin un cont principal activ.";

/** Active users that count as owner once `changes` are applied. */
const ownersAfter = (all: AdminUser[], changes: Record<string, Partial<Pick<AdminUser, "owner" | "active">>>) =>
  effectiveOwnerIds(all.map((u) => ({ ...u, ...changes[u.id] })).filter((u) => u.active));

async function adminContext() {
  const ctx = await tms();
  if (ctx.user.role !== "admin" && !ctx.user.fallback) throw new Error("Doar administratorii pot gestiona utilizatorii.");
  const users = await getUserRepository();
  if (!users) throw new Error("Nu este configurat un depozit de utilizatori (Supabase sau LEADS_DRIVER=local).");
  return { ...ctx, users };
}

export async function createUser(_prev: UserActionState, fd: FormData): Promise<UserActionState> {
  return guard(async () => {
    const { users, user } = await adminContext();
    const wantsOwner = bool(fd, "owner");
    if (wantsOwner && !user.isOwner) return { error: OWNER_ONLY };
    const name = req(fd, "name");
    const email = req(fd, "email").toLowerCase();
    const role = req(fd, "role");
    const typed = str(fd, "password");
    const fieldErrors: Record<string, string> = {};
    if (!name) fieldErrors.name = "Completează numele.";
    if (!EMAIL_RE.test(email)) fieldErrors.email = "Adresa de e-mail nu este validă.";
    if (!isRole(role)) fieldErrors.role = "Alege rolul.";
    if (typed && typed.length < MIN_PASSWORD_LENGTH) fieldErrors.password = `Parola trebuie să aibă cel puțin ${MIN_PASSWORD_LENGTH} caractere.`;
    if (Object.keys(fieldErrors).length || !isRole(role)) return { error: "Verifică câmpurile marcate.", fieldErrors };
    if ((await users.list()).some((u) => u.email.toLowerCase() === email)) return { error: "Există deja un utilizator cu acest e-mail.", fieldErrors: { email: "E-mail existent." } };
    const password = typed ?? generate();
    await users.upsert({ name, email, role, passwordHash: await hashPassword(password), active: true, owner: wantsOwner });
    revalidatePath("/admin/setari/utilizatori");
    return { ok: true, message: `Utilizatorul ${name} a fost creat.`, password, email };
  }) as Promise<UserActionState>;
}

export async function updateUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { users, user } = await adminContext();
    const id = req(fd, "id");
    const role = req(fd, "role");
    const active = bool(fd, "active");
    if (!isRole(role)) return { error: "Rol invalid." };
    const target = await users.getById(id);
    if (!target) return { error: "Utilizatorul nu mai există." };
    const all = await users.list();
    const wasOwner = effectiveOwnerIds(all).has(id) || target.owner === true;
    if (!user.isOwner && wasOwner) return { error: OWNER_ONLY };
    // the toggle is only rendered for owners; a non-owner can never change the flag
    const nextOwner = user.isOwner ? bool(fd, "owner") : target.owner === true;
    if (user.isOwner && !nextOwner && wasOwner) {
      const after = ownersAfter(all, { [id]: { owner: false, active } });
      if (after.size === 0 || after.has(id)) return { error: LAST_OWNER };
    }
    if (user.isOwner && nextOwner && !active) return { error: "Un cont principal trebuie să fie activ." };
    if (!active && wasOwner && ownersAfter(all, { [id]: { active } }).size === 0) return { error: LAST_OWNER };
    const otherActiveAdmins = all.filter((u) => u.id !== id && u.active && u.role === "admin").length;
    if ((role !== "admin" || !active) && target.role === "admin" && target.active && otherActiveAdmins === 0) return { error: "Trebuie să rămână cel puțin un administrator activ." };
    if (!active && user.id === id) return { error: "Nu îți poți dezactiva propriul cont." };
    const withHash = await users.getByEmailWithHash(target.email);
    if (!withHash) return { error: "Utilizatorul nu mai există." };
    await users.upsert({ name: target.name, email: target.email, role, passwordHash: withHash.passwordHash, active, owner: nextOwner });
    revalidatePath("/admin/setari/utilizatori");
    return { ok: true, message: "Utilizatorul a fost actualizat." };
  });
}

export async function resetUserPassword(_prev: UserActionState, fd: FormData): Promise<UserActionState> {
  return guard(async () => {
    const { users, user } = await adminContext();
    const target = await users.getById(req(fd, "id"));
    if (!target) return { error: "Utilizatorul nu mai există." };
    if (!user.isOwner && (target.owner === true || effectiveOwnerIds(await users.list()).has(target.id))) return { error: OWNER_ONLY };
    const password = generate();
    await users.upsert({ name: target.name, email: target.email, role: target.role, passwordHash: await hashPassword(password), active: target.active });
    revalidatePath("/admin/setari/utilizatori");
    return { ok: true, message: `Parola lui ${target.name} a fost resetată.`, password, email: target.email };
  }) as Promise<UserActionState>;
}
