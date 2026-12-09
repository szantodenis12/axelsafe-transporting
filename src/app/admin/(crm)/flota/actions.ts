"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, clean, guard, int, num, req, str, type ActionState } from "@/lib/tms/forms";
import { OWNERSHIP, VEHICLE_STATUS, type CarrierData, type VehicleData } from "@/lib/tms/kinds";
import { deleteAlertRow, normPlate, readUpload, saveAlertRow, toggleAlertRow } from "./shared";

const FUELS = ["Diesel", "Benzină", "Hibrid", "Electric"] as const;

export async function saveVehicle(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const plate = normPlate(req(fd, "plate"));
    const make = req(fd, "make");
    const statusKey = req(fd, "status");
    const fieldErrors: Record<string, string> = {};
    if (!plate) fieldErrors.plate = "Completează numărul de înmatriculare.";
    if (!make) fieldErrors.make = "Completează marca / modelul.";
    if (!(statusKey in VEHICLE_STATUS)) fieldErrors.status = "Alege statusul.";
    if (plate && !bool(fd, "allowDuplicate")) {
      const { rows } = await store.list<VehicleData>("vehicle", { search: plate, limit: 50 });
      if (rows.some((r) => r.id !== id && normPlate(r.data.plate) === plate)) fieldErrors.plate = "Mai există un vehicul cu acest număr. Bifează „Salvează oricum” dacă este intenționat.";
    }
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const ownerId = str(fd, "ownerId");
    const owner = ownerId ? await store.get<CarrierData>(ownerId) : null;
    const ownership = str(fd, "ownership");
    const fuel = str(fd, "fuel");
    const gpsProvider = str(fd, "gpsProvider");
    const gpsDevice = str(fd, "gpsDevice");
    const fields = {
      ownerId: owner ? owner.id : undefined,
      ownerName: owner?.data.name,
      driverId: str(fd, "driverId"),
      ownership: ownership && ownership in OWNERSHIP ? (ownership as keyof typeof OWNERSHIP) : undefined,
      status: statusKey as keyof typeof VEHICLE_STATUS,
      make,
      type: str(fd, "type"),
      vin: str(fd, "vin")?.toUpperCase(),
      plate,
      firstRegistration: str(fd, "firstRegistration"),
      fuel: FUELS.find((f) => f === fuel),
      euro: str(fd, "euro"),
      maxWeightKg: int(fd, "maxWeightKg"),
      payloadKg: int(fd, "payloadKg"),
      pallets: int(fd, "pallets"),
      length: num(fd, "length"),
      width: num(fd, "width"),
      height: num(fd, "height"),
      gps: gpsProvider || gpsDevice ? { provider: gpsProvider, deviceId: gpsDevice } : undefined,
      notes: str(fd, "notes"),
    };
    const title = `${plate} ${make}`.trim();
    if (id) {
      // shallow merge keeps alerts + files; undefined keys are removed
      await store.update<VehicleData>(id, { title, status: fields.status, data: fields }, actor);
      revalidatePath("/admin/flota");
      revalidatePath(`/admin/flota/${id}`);
      return { ok: true, message: "Vehiculul a fost salvat.", redirectTo: `/admin/flota/${id}` };
    }
    const rec = await store.insert<VehicleData>("vehicle", { title, status: fields.status, data: { ...clean(fields), alerts: [] } }, actor);
    revalidatePath("/admin/flota");
    return { ok: true, message: "Vehiculul a fost adăugat.", redirectTo: `/admin/flota/${rec.id}` };
  });
}

export async function archiveVehicle(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/flota");
    return { ok: true, redirectTo: "/admin/flota" };
  });
}

export async function saveVehicleAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await saveAlertRow("vehicle", store, actor, fd);
  revalidatePath(`/admin/flota/${str(fd, "id")}`);
  return r;
}
export async function toggleVehicleAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await toggleAlertRow("vehicle", store, actor, fd);
  revalidatePath(`/admin/flota/${str(fd, "id")}`);
  return r;
}
export async function deleteVehicleAlert(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { store, actor } = await tms();
  const r = await deleteAlertRow("vehicle", store, actor, fd);
  revalidatePath(`/admin/flota/${str(fd, "id")}`);
  return r;
}

export async function uploadVehicleDoc(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const file = await readUpload(fd, "file");
    if (!file) return { error: "Alege un fișier.", fieldErrors: { file: "Alege un fișier." } };
    const rec = await store.get<VehicleData>(id);
    if (!rec || rec.kind !== "vehicle") throw new Error("Vehiculul nu mai există.");
    const docType = str(fd, "docType") ?? "Altele";
    const path = await store.uploadFile(id, file);
    const files = [...(rec.data.files ?? []), { path, name: file.name, docType, uploadedAt: new Date().toISOString() }];
    await store.update(id, { data: { files } }, actor, { action: "file", message: `${docType}: ${file.name}` });
    revalidatePath(`/admin/flota/${id}`);
    return { ok: true, message: "Documentul a fost încărcat." };
  });
}

export async function deleteVehicleDoc(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const path = req(fd, "path");
    const rec = await store.get<VehicleData>(id);
    if (!rec || rec.kind !== "vehicle") throw new Error("Vehiculul nu mai există.");
    const gone = (rec.data.files ?? []).find((f) => f.path === path);
    await store.update(id, { data: { files: (rec.data.files ?? []).filter((f) => f.path !== path) } }, actor, { action: "file", message: `Document șters: ${gone?.name ?? ""}` });
    await store.deleteFile(path).catch(() => undefined);
    revalidatePath(`/admin/flota/${id}`);
    return { ok: true, message: "Documentul a fost șters." };
  });
}
