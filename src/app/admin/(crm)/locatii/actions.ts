"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, req, str, type ActionState } from "@/lib/tms/forms";
import type { LocationData } from "@/lib/tms/kinds";

/** Reference module: create / update a saved loading-unloading location. */
export async function saveLocation(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const data = clean<LocationData>({
      company: str(fd, "company"),
      address: req(fd, "address"),
      city: req(fd, "city"),
      postalCode: str(fd, "postalCode"),
      country: req(fd, "country"),
      contact: str(fd, "contact"),
      phone: str(fd, "phone"),
      gps: str(fd, "gps"),
      hours: str(fd, "hours"),
      notes: str(fd, "notes"),
    });
    const fieldErrors: Record<string, string> = {};
    if (!data.address) fieldErrors.address = "Completează adresa.";
    if (!data.city) fieldErrors.city = "Completează localitatea.";
    if (!data.country) fieldErrors.country = "Alege țara.";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const title = data.company ? `${data.company} — ${data.city}` : `${data.address}, ${data.city}`;
    if (id) {
      await store.update<LocationData>(id, { title, data, replaceData: true }, actor);
      revalidatePath("/admin/locatii");
      return { ok: true, message: "Locația a fost salvată." };
    }
    const rec = await store.insert<LocationData>("location", { title, data }, actor);
    revalidatePath("/admin/locatii");
    return { ok: true, message: "Locația a fost adăugată.", redirectTo: `/admin/locatii/${rec.id}` };
  });
}

export async function archiveLocation(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    await store.update(id, { archived: true }, actor);
    revalidatePath("/admin/locatii");
    return { ok: true, redirectTo: "/admin/locatii" };
  });
}
