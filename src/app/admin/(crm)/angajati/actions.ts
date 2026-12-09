"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { all, bool, clean, guard, req, str, type ActionState } from "@/lib/tms/forms";
import { EMPLOYEE_TYPES, type DriverData } from "@/lib/tms/kinds";
import { deleteAlertRow, saveAlertRow, toggleAlertRow } from "../flota/shared";

export async function saveEmployee(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const name = req(fd, "name");
    const type = EMPLOYEE_TYPES.find((t) => t === str(fd, "type"));
    const fieldErrors: Record<string, string> = {};
    if (!name) fieldErrors.name = "Completează numele.";
    if (!type) fieldErrors.type = "Alege funcția.";
    if (Object.keys(fieldErrors).length || !type) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const licNumber = str(fd, "licNumber");
    const licExpiry = str(fd, "licExpiry");
    const categories = all(fd, "licCategories");
    const active = bool(fd, "active");
    const fields = {
      name,
      type,
      active,
      phone: str(fd, "phone"),
      email: str(fd, "email"),
      hiredAt: str(fd, "hiredAt"),
      licence: licNumber || licExpiry || categories.length ? clean({ number: licNumber, categories: categories.length ? categories : undefined, expiry: licExpiry }) : undefined,
      notes: str(fd, "notes"),
    };
    const status = active ? "active" : "inactive";
    if (id) {
      await store.update<DriverData>(id, { title: name, status, data: fields }, actor);
      revalidatePath("/admin/angajati");
      return { ok: true, message: "Angajatul a fost salvat.", redirectTo: `/admin/angajati/${id}` };
    }
    const rec = await store.insert<DriverData>("driver", { title: name, status, data: { ...clean(fields), alerts: [] } }, actor);
    revalidatePath("/admin/angajati");
    return { ok: true, message: "Angajatul a fost adăugat.", redirectTo: `/admin/angajati/${rec.id}` };
  });
}

export async function archiveEmployee(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/angajati");
    return { ok: true, redirectTo: "/admin/angajati" };
  });
}

export async function saveEmployeeAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await saveAlertRow("driver", store, actor, fd);
  revalidatePath(`/admin/angajati/${str(fd, "id")}`);
  return r;
}
export async function toggleEmployeeAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await toggleAlertRow("driver", store, actor, fd);
  revalidatePath(`/admin/angajati/${str(fd, "id")}`);
  return r;
}
export async function deleteEmployeeAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await deleteAlertRow("driver", store, actor, fd);
  revalidatePath(`/admin/angajati/${str(fd, "id")}`);
  return r;
}
