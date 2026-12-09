"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, guard, req, str, type ActionState } from "@/lib/tms/forms";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/admin/password";
import { getUserRepository } from "@/lib/leads/repository";
import { USER_ROLES, type UserRole } from "@/lib/leads/schema";

/** ActionState + the one-time password to show on screen. */
export type UserActionState = ActionState & { password?: string; email?: string };

const isRole = (v: string): v is UserRole => (USER_ROLES as readonly string[]).includes(v);
const generate = () => randomBytes(12).toString("base64url");
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function adminContext() {
  const ctx = await tms();
  if (ctx.user.role !== "admin" && !ctx.user.fallback) throw new Error("Doar administratorii pot gestiona utilizatorii.");
  const users = await getUserRepository();
  if (!users) throw new Error("Nu este configurat un depozit de utilizatori (Supabase sau LEADS_DRIVER=local).");
  return { ...ctx, users };
}

export async function createUser(_prev: UserActionState, fd: FormData): Promise<UserActionState> {
  return guard(async () => {
    const { users } = await adminContext();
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
    await users.upsert({ name, email, role, passwordHash: await hashPassword(password), active: true });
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
    const otherActiveAdmins = all.filter((u) => u.id !== id && u.active && u.role === "admin").length;
    if ((role !== "admin" || !active) && target.role === "admin" && target.active && otherActiveAdmins === 0) return { error: "Trebuie să rămână cel puțin un administrator activ." };
    if (!active && user.id === id) return { error: "Nu îți poți dezactiva propriul cont." };
    const withHash = await users.getByEmailWithHash(target.email);
    if (!withHash) return { error: "Utilizatorul nu mai există." };
    await users.upsert({ name: target.name, email: target.email, role, passwordHash: withHash.passwordHash, active });
    revalidatePath("/admin/setari/utilizatori");
    return { ok: true, message: "Utilizatorul a fost actualizat." };
  });
}

export async function resetUserPassword(_prev: UserActionState, fd: FormData): Promise<UserActionState> {
  return guard(async () => {
    const { users } = await adminContext();
    const target = await users.getById(req(fd, "id"));
    if (!target) return { error: "Utilizatorul nu mai există." };
    const password = generate();
    await users.upsert({ name: target.name, email: target.email, role: target.role, passwordHash: await hashPassword(password), active: target.active });
    revalidatePath("/admin/setari/utilizatori");
    return { ok: true, message: `Parola lui ${target.name} a fost resetată.`, password, email: target.email };
  }) as Promise<UserActionState>;
}
