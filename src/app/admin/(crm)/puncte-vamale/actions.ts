"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, req, str, type ActionState } from "@/lib/tms/forms";
import type { CustomsData } from "@/lib/tms/kinds";

export async function saveCustoms(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const data = clean<CustomsData>({
      name: req(fd, "name"),
      code: str(fd, "code")?.toUpperCase(),
      address: req(fd, "address"),
      city: str(fd, "city"),
      postalCode: str(fd, "postalCode"),
      country: str(fd, "country"),
      phone: str(fd, "phone"),
      email: str(fd, "email"),
      schedule: str(fd, "schedule"),
    });
    const fieldErrors: Record<string, string> = {};
    if (!data.name) fieldErrors.name = "Completează denumirea.";
    if (!data.address) fieldErrors.address = "Completează adresa.";
    if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) fieldErrors.email = "E-mail invalid.";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };
    if (id) {
      await store.update<CustomsData>(id, { title: data.name, data, replaceData: true }, actor);
      revalidatePath("/admin/puncte-vamale");
      return { ok: true, message: "Punctul vamal a fost salvat." };
    }
    const rec = await store.insert<CustomsData>("customs", { title: data.name, data }, actor);
    revalidatePath("/admin/puncte-vamale");
    return { ok: true, message: "Punctul vamal a fost adăugat.", redirectTo: `/admin/puncte-vamale/${rec.id}` };
  });
}

export async function archiveCustoms(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/puncte-vamale");
    return { ok: true, redirectTo: "/admin/puncte-vamale" };
  });
}
