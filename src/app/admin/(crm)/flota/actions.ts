"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { all, bool, clean, guard, int, isIsoDate, num, req, str, type ActionState } from "@/lib/tms/forms";
import { CURRENCIES, OWNERSHIP, VEHICLE_STATUS, today, type CarrierData, type ExpenseData, type MaintenancePlan, type OdometerReading, type OrderData, type VehicleData } from "@/lib/tms/kinds";
import { DRIVEN_STATUS, estimateOdometer } from "@/lib/tms/fleet";
import { fmtInt } from "@/lib/tms/format";
import { driverFields } from "@/lib/tms/vehicle-drivers";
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
      ...driverFields(all(fd, "driverIds")),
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

/* ───────── Kilometraj ───────── */

async function loadVehicle(id: string) {
  const { store, actor } = await tms();
  const rec = await store.get<VehicleData>(id);
  if (!rec || rec.kind !== "vehicle") throw new Error("Vehiculul nu mai există.");
  return { store, actor, rec };
}

export async function addOdometerReading(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const date = str(fd, "date");
    const km = int(fd, "km");
    const fieldErrors: Record<string, string> = {};
    if (!isIsoDate(date)) fieldErrors.date = "Alege data citirii.";
    if (km == null || km <= 0) fieldErrors.km = "Completează kilometrajul.";
    if (Object.keys(fieldErrors).length || !date || km == null) return { error: "Verifică câmpurile marcate.", fieldErrors };
    const { store, actor, rec } = await loadVehicle(id);
    const list = rec.data.odometer ?? [];
    const prev = list.filter((r) => r.date <= date).sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km)[0];
    const next = list.filter((r) => r.date > date).sort((a, b) => a.date.localeCompare(b.date) || a.km - b.km)[0];
    if (prev && km < prev.km) return { error: "Kilometrajul nu poate fi mai mic decât citirea anterioară.", fieldErrors: { km: `Cel puțin ${fmtInt(prev.km)} km (citirea din ${prev.date.split("-").reverse().join(".")}).` } };
    if (next && km > next.km) return { error: "Kilometrajul nu poate fi mai mare decât o citire ulterioară.", fieldErrors: { km: `Cel mult ${fmtInt(next.km)} km (citirea din ${next.date.split("-").reverse().join(".")}).` } };
    const reading: OdometerReading = clean<OdometerReading>({ id: crypto.randomUUID(), date, km, source: "manual", note: str(fd, "note") });
    await store.update<VehicleData>(id, { data: { odometer: [...list, reading] } }, actor, { action: "updated", message: `Kilometraj: ${fmtInt(km)} km (${date})` });
    revalidatePath(`/admin/flota/${id}`);
    return { ok: true, message: "Citirea a fost adăugată." };
  });
}

export async function deleteOdometerReading(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const readingId = req(fd, "readingId");
    const { store, actor, rec } = await loadVehicle(id);
    const gone = (rec.data.odometer ?? []).find((r) => r.id === readingId);
    await store.update<VehicleData>(id, { data: { odometer: (rec.data.odometer ?? []).filter((r) => r.id !== readingId) } }, actor, { action: "updated", message: `Citire kilometraj ștearsă: ${gone ? fmtInt(gone.km) : ""} km` });
    revalidatePath(`/admin/flota/${id}`);
    return { ok: true, message: "Citirea a fost ștearsă." };
  });
}

/* ───────── Mentenanță ───────── */

export async function saveMaintenancePlan(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const planId = str(fd, "planId");
    const type = str(fd, "type");
    const everyKm = int(fd, "everyKm");
    const everyMonths = int(fd, "everyMonths");
    const lastKm = int(fd, "lastKm");
    const lastDate = str(fd, "lastDate");
    const fieldErrors: Record<string, string> = {};
    if (!type) fieldErrors.type = "Alege sau scrie tipul.";
    if (!everyKm && !everyMonths) fieldErrors.everyKm = "Completează intervalul în km sau în luni.";
    if (everyKm && lastKm == null) fieldErrors.lastKm = "Completează kilometrajul la ultima efectuare.";
    if (everyMonths && !isIsoDate(lastDate)) fieldErrors.lastDate = "Completează data ultimei efectuări.";
    if (lastDate && !isIsoDate(lastDate)) fieldErrors.lastDate = "Data nu este validă.";
    if (Object.keys(fieldErrors).length || !type) return { error: "Verifică câmpurile marcate.", fieldErrors };
    const { store, actor, rec } = await loadVehicle(id);
    const plan = clean<MaintenancePlan>({
      id: planId ?? crypto.randomUUID(),
      type,
      everyKm: everyKm && everyKm > 0 ? everyKm : undefined,
      everyMonths: everyMonths && everyMonths > 0 ? everyMonths : undefined,
      lastKm,
      lastDate,
      warnKm: int(fd, "warnKm"),
      notes: str(fd, "notes"),
    });
    const list = rec.data.maintenance ?? [];
    const maintenance = planId ? list.map((m) => (m.id === planId ? plan : m)) : [...list, plan];
    await store.update<VehicleData>(id, { data: { maintenance } }, actor, { action: "updated", message: `${planId ? "Plan de mentenanță modificat" : "Plan de mentenanță adăugat"}: ${type}` });
    revalidatePath(`/admin/flota/${id}`);
    revalidatePath("/admin/alerte");
    return planId ? { ok: true, message: "Planul a fost salvat.", redirectTo: `/admin/flota/${id}?tab=mentenanta` } : { ok: true, message: "Planul a fost adăugat." };
  });
}

export async function deleteMaintenancePlan(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const planId = req(fd, "planId");
    const { store, actor, rec } = await loadVehicle(id);
    const gone = (rec.data.maintenance ?? []).find((m) => m.id === planId);
    await store.update<VehicleData>(id, { data: { maintenance: (rec.data.maintenance ?? []).filter((m) => m.id !== planId) } }, actor, { action: "updated", message: `Plan de mentenanță șters: ${gone?.type ?? ""}` });
    revalidatePath(`/admin/flota/${id}`);
    revalidatePath("/admin/alerte");
    return { ok: true, message: "Planul a fost șters." };
  });
}

/** Sets lastKm = current estimated km and lastDate = today; optionally records a "Reparații auto" expense. */
export async function markMaintenanceDone(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const planId = req(fd, "planId");
    const amount = num(fd, "amount");
    const currency = CURRENCIES.find((c) => c === str(fd, "currency")) ?? "RON";
    if (amount != null && amount < 0) return { error: "Suma nu este validă." };
    const { store, actor, rec } = await loadVehicle(id);
    const plan = (rec.data.maintenance ?? []).find((m) => m.id === planId);
    if (!plan) throw new Error("Planul nu mai există.");
    const orders = (await store.list<OrderData>("order", { status: [...DRIVEN_STATUS], limit: 5000 })).rows;
    const km = estimateOdometer(rec, orders).km;
    const date = today();
    const updated = clean<MaintenancePlan>({ ...plan, lastKm: km ?? plan.lastKm, lastDate: date });
    await store.update<VehicleData>(id, { data: { maintenance: (rec.data.maintenance ?? []).map((m) => (m.id === planId ? updated : m)) } }, actor, { action: "updated", message: `Mentenanță efectuată: ${plan.type}${km != null ? ` la ${fmtInt(km)} km` : ""}` });
    if (amount != null && amount > 0) {
      await store.insert<ExpenseData>(
        "expense",
        { title: `Reparații auto · ${plan.type}`, status: "unpaid", data: clean<ExpenseData>({ category: "Reparații auto", expenseType: "direct", vehicleId: id, date, currency, amount, description: `${plan.type} (mentenanță)${km != null ? ` la ${fmtInt(km)} km` : ""}`, paid: false, odometerKm: km ?? undefined }) },
        actor,
      );
      revalidatePath("/admin/cheltuieli");
    }
    revalidatePath(`/admin/flota/${id}`);
    revalidatePath("/admin/alerte");
    return { ok: true, message: km == null ? "Marcat ca efectuat (fără kilometraj: nu există nicio citire)." : "Marcat ca efectuat." };
  });
}
