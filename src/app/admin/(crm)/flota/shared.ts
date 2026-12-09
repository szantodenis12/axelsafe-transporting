/**
 * Helpers shared by Flotă and Angajați (dated alerts, uploads, plate normalisation).
 * Not a "use server" file: plain server-side helpers imported by the actions and pages.
 */
import { daysUntil } from "@/lib/tms/format";
import { clean, guard, int, req, str, type ActionState } from "@/lib/tms/forms";
import type { DatedAlert, DriverData, VehicleData } from "@/lib/tms/kinds";
import type { Tone } from "@/lib/tms/status";
import type { Actor, TmsStore } from "@/lib/tms/types";

export const MAX_UPLOAD = 20 * 1024 * 1024;
const OK_EXT = /\.(pdf|jpe?g|png|webp|heic|xml)$/i;

/** "b 123-abc" → "B123ABC". */
export const normPlate = (s?: string | null) => (s ?? "").toUpperCase().replace(/[\s.\-_]+/g, "");

/** Reads an uploaded file from FormData; null when none was chosen; throws a readable error when invalid. */
export async function readUpload(fd: FormData, name: string): Promise<{ name: string; type: string; bytes: Uint8Array } | null> {
  const f = fd.get(name);
  if (!(f instanceof File) || f.size === 0) return null;
  if (f.size > MAX_UPLOAD) throw new Error("Fișierul depășește 20 MB.");
  if (!OK_EXT.test(f.name)) throw new Error("Tip de fișier neacceptat (pdf, jpg, png, webp, heic, xml).");
  return { name: f.name, type: f.type || "application/octet-stream", bytes: new Uint8Array(await f.arrayBuffer()) };
}

export const fileHref = (path: string) => `/admin/fisiere?path=${encodeURIComponent(path)}`;

export function alertState(a: Pick<DatedAlert, "expiry" | "daysBefore" | "done">): { tone: Tone; label: string; days: number | null } {
  if (a.done) return { tone: "grey", label: "Rezolvat", days: null };
  const days = daysUntil(a.expiry);
  if (days === null) return { tone: "grey", label: "—", days };
  if (days < 0) return { tone: "red", label: "Expirat", days };
  if (days <= (a.daysBefore ?? 20)) return { tone: "amber", label: "În curând", days };
  return { tone: "green", label: "Valabil", days };
}

export const daysLabel = (days: number | null) => (days === null ? "" : days === 0 ? "azi" : days > 0 ? `în ${days} ${days === 1 ? "zi" : "zile"}` : `acum ${-days} ${days === -1 ? "zi" : "zile"}`);

/** The open alert with the earliest expiry. */
export function nextAlert(alerts: DatedAlert[] | undefined): DatedAlert | undefined {
  return (alerts ?? []).filter((a) => !a.done && a.expiry).sort((a, b) => a.expiry.localeCompare(b.expiry))[0];
}

type Kind = "vehicle" | "driver";
const BASE: Record<Kind, string> = { vehicle: "/admin/flota", driver: "/admin/angajati" };

type WithAlerts = { alerts: DatedAlert[] };

async function load(store: TmsStore, id: string, kind: Kind) {
  const rec = await store.get<VehicleData | DriverData>(id);
  if (!rec || rec.kind !== kind) throw new Error("Înregistrarea nu mai există.");
  return rec as typeof rec & { data: WithAlerts };
}

/** Add / update one dated alert of a vehicle or employee. */
export function saveAlertRow(kind: Kind, store: TmsStore, actor: Actor, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const alertId = str(fd, "alertId");
    const type = str(fd, "type");
    const expiry = str(fd, "expiry");
    const fieldErrors: Record<string, string> = {};
    if (!type) fieldErrors.type = "Alege sau scrie tipul.";
    if (!expiry) fieldErrors.expiry = "Completează data expirării.";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };
    const rec = await load(store, id, kind);
    const row: DatedAlert = clean<DatedAlert>({
      id: alertId ?? crypto.randomUUID(),
      type: type ?? "",
      date: str(fd, "date"),
      expiry: expiry ?? "",
      daysBefore: int(fd, "daysBefore") ?? 20,
      km: int(fd, "km"),
      notes: str(fd, "notes"),
      done: alertId ? rec.data.alerts.find((a) => a.id === alertId)?.done : undefined,
    });
    const alerts = alertId ? rec.data.alerts.map((a) => (a.id === alertId ? row : a)) : [...rec.data.alerts, row];
    await store.update(id, { data: { alerts } }, actor, { action: "updated", message: `${alertId ? "Alertă modificată" : "Alertă adăugată"}: ${row.type}` });
    return alertId ? { ok: true, message: "Alerta a fost salvată.", redirectTo: `${BASE[kind]}/${id}?tab=alerte` } : { ok: true, message: "Alerta a fost adăugată." };
  });
}

export function toggleAlertRow(kind: Kind, store: TmsStore, actor: Actor, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const alertId = req(fd, "alertId");
    const rec = await load(store, id, kind);
    const alerts = rec.data.alerts.map((a) => (a.id === alertId ? { ...a, done: !a.done } : a));
    await store.update(id, { data: { alerts } }, actor, { action: "updated", message: "Stare alertă schimbată" });
    return { ok: true };
  });
}

export function deleteAlertRow(kind: Kind, store: TmsStore, actor: Actor, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const id = req(fd, "id");
    const alertId = req(fd, "alertId");
    const rec = await load(store, id, kind);
    const gone = rec.data.alerts.find((a) => a.id === alertId);
    await store.update(id, { data: { alerts: rec.data.alerts.filter((a) => a.id !== alertId) } }, actor, { action: "updated", message: `Alertă ștearsă: ${gone?.type ?? ""}` });
    return { ok: true, message: "Alerta a fost ștearsă." };
  });
}
