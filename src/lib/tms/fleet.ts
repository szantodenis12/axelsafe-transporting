/**
 * Fleet maths (isomorphic, pure): odometer estimate, fuel consumption, maintenance plans.
 * Everything takes already-loaded records so callers decide how much to load (orders load once).
 */
import { haversineKm } from "./geo";
import { DEFAULT_WARN_KM, addDays, type ExpenseData, type MaintenancePlan, type OdometerReading, type OrderData, type VehicleData, type VendorInvoiceData } from "./kinds";
import type { TmsRecord } from "./types";

/** "b 123-abc" → "B123ABC". */
export const normPlate = (s?: string | null) => (s ?? "").toUpperCase().replace(/[\s.\-_]+/g, "");

export const diffDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

/** Adds calendar months to "YYYY-MM-DD" (day clamped to the end of the month). */
export function addMonths(isoDate: string, months: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0, 12)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/* ───────── orders ↔ vehicle ───────── */

/** Statuses of orders whose route km count as driven (cargo already unloaded). */
export const DRIVEN_STATUS = ["unloaded", "docs_pending", "done"] as const;
const driven = new Set<string>(DRIVEN_STATUS);

type OrderRec = TmsRecord<OrderData>;
type VehicleRec = TmsRecord<VehicleData>;

/** Date the trip ended: unloading, completion, or the last unload stop / order date as fallback. */
export function tripDate(o: OrderData): string {
  const last = [...(o.stops ?? [])].reverse().find((s) => s.kind === "unload")?.date;
  return (o.unloadedAt ?? o.doneAt ?? last ?? o.date).slice(0, 10);
}

/** An order belongs to a vehicle by its id, or by plate when the order carries no vehicle id. */
export function orderOnVehicle(o: OrderData, vehicleId: string, plate: string): boolean {
  const v = o.vehicle;
  if (!v) return false;
  if (v.vehicleId) return v.vehicleId === vehicleId;
  return !!v.plate && normPlate(v.plate) === normPlate(plate);
}

export const isDrivenOrder = (o: OrderRec) => !!o.status && driven.has(o.status);

/* ───────── odometer ───────── */

export type OdometerTrip = { id: string; number?: string; date: string; km: number; route: string };
export type OdometerEstimate = {
  /** Latest manual / gps reading (the base of the estimate). */
  base: OdometerReading | null;
  /** Base km + km of the trips done after it; null without a base reading. */
  km: number | null;
  tripKm: number;
  trips: OdometerTrip[];
};

export const sortedReadings = (v: VehicleData) => [...(v.odometer ?? [])].sort((a, b) => b.date.localeCompare(a.date) || b.km - a.km);

export function estimateOdometer(vehicle: VehicleRec, orders: OrderRec[]): OdometerEstimate {
  const base = sortedReadings(vehicle.data).find((r) => r.source === "manual" || r.source === "gps") ?? null;
  const trips: OdometerTrip[] = [];
  for (const o of orders) {
    const km = o.data.route?.km;
    if (!isDrivenOrder(o) || !km || km <= 0 || !orderOnVehicle(o.data, vehicle.id, vehicle.data.plate)) continue;
    const date = tripDate(o.data);
    if (base && date <= base.date) continue;
    const from = o.data.stops.find((s) => s.kind === "load")?.city ?? o.data.route?.from ?? "?";
    const to = [...o.data.stops].reverse().find((s) => s.kind === "unload")?.city ?? o.data.route?.to ?? "?";
    trips.push({ id: o.id, number: o.number, date, km, route: `${from} → ${to}` });
  }
  trips.sort((a, b) => b.date.localeCompare(a.date));
  const tripKm = trips.reduce((s, t) => s + t.km, 0);
  return { base, km: base ? base.km + tripKm : null, tripKm, trips };
}

const MAX_GAP_KM = 300; // a jump between two pings longer than this is a gap in the trail, not driving

/** Km from the driver-phone trail (`positions`) of the orders done with this vehicle after `afterDate`. Null when no trail exists. */
export function positionKm(vehicle: VehicleRec, orders: OrderRec[], afterDate?: string): { km: number; orders: number } | null {
  let km = 0;
  let n = 0;
  for (const o of orders) {
    if (!orderOnVehicle(o.data, vehicle.id, vehicle.data.plate)) continue;
    const pts = (o.data.positions ?? [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && (!afterDate || p.at.slice(0, 10) > afterDate))
      .sort((a, b) => a.at.localeCompare(b.at));
    if (pts.length < 2) continue;
    let sum = 0;
    for (let i = 1; i < pts.length; i++) {
      const d = haversineKm([pts[i - 1].lat, pts[i - 1].lon], [pts[i].lat, pts[i].lon]);
      if (d <= MAX_GAP_KM) sum += d;
    }
    km += sum;
    n += 1;
  }
  return n ? { km: Math.round(km), orders: n } : null;
}

/* ───────── fuel consumption ───────── */

export type FuelFill = { id: string; date: string; liters: number; odometerKm: number; href: string };
export type FuelPair = { id: string; date: string; liters: number; km: number; l100: number };
export type FuelStats = { fills: number; last: FuelPair | null; avg90: number | null; pairs: FuelPair[] };

/** Fuel records of one vehicle that carry both liters and odometer. */
export function fuelFills(vehicleId: string, expenses: TmsRecord<ExpenseData>[], invoices: TmsRecord<VendorInvoiceData>[]): FuelFill[] {
  const out: FuelFill[] = [];
  const take = (id: string, date: string, d: { category?: string; vehicleId?: string; liters?: number; odometerKm?: number }, href: string) => {
    if (d.vehicleId !== vehicleId || d.category !== "Combustibil" || !(d.liters && d.liters > 0) || !(d.odometerKm && d.odometerKm > 0)) return;
    out.push({ id, date, liters: d.liters, odometerKm: d.odometerKm, href });
  };
  for (const e of expenses) take(e.id, e.data.date, e.data, `/admin/cheltuieli/${e.id}`);
  for (const i of invoices) take(i.id, i.data.issueDate, i.data, `/admin/facturi-furnizori/${i.id}`);
  return out;
}

/** l/100 km between consecutive fills (by odometer): liters of the later fill / km since the earlier one. */
export function fuelStats(fills: FuelFill[], today: string): FuelStats {
  const sorted = [...fills].sort((a, b) => a.odometerKm - b.odometerKm || a.date.localeCompare(b.date));
  const pairs: FuelPair[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const km = sorted[i].odometerKm - sorted[i - 1].odometerKm;
    if (km <= 0) continue;
    pairs.push({ id: sorted[i].id, date: sorted[i].date, liters: sorted[i].liters, km, l100: (sorted[i].liters / km) * 100 });
  }
  const since = addDays(today, -90);
  const recent = pairs.filter((p) => p.date >= since);
  const km90 = recent.reduce((s, p) => s + p.km, 0);
  const l90 = recent.reduce((s, p) => s + p.liters, 0);
  return { fills: sorted.length, last: pairs.length ? pairs[pairs.length - 1] : null, avg90: km90 > 0 ? (l90 / km90) * 100 : null, pairs };
}

/* ───────── maintenance ───────── */

export type PlanLevel = "ok" | "soon" | "overdue" | "unknown";
export type PlanStatus = {
  plan: MaintenancePlan;
  nextKm: number | null;
  remainingKm: number | null;
  nextDate: string | null;
  remainingDays: number | null;
  level: PlanLevel;
  /** Which limit triggered `soon` / `overdue`. */
  byKm: boolean;
  byDate: boolean;
};

export const SOON_DAYS = 20;

export function planStatus(plan: MaintenancePlan, currentKm: number | null, today: string): PlanStatus {
  const nextKm = plan.everyKm && plan.lastKm != null ? plan.lastKm + plan.everyKm : null;
  const nextDate = plan.everyMonths && plan.lastDate ? addMonths(plan.lastDate, plan.everyMonths) : null;
  const remainingKm = nextKm != null && currentKm != null ? nextKm - currentKm : null;
  const remainingDays = nextDate ? diffDays(today, nextDate) : null;
  const warn = plan.warnKm ?? DEFAULT_WARN_KM;
  const kmOver = remainingKm != null && remainingKm < 0;
  const dateOver = remainingDays != null && remainingDays < 0;
  const kmSoon = remainingKm != null && remainingKm <= warn;
  const dateSoon = remainingDays != null && remainingDays <= SOON_DAYS;
  const known = remainingKm != null || remainingDays != null;
  const level: PlanLevel = !known ? "unknown" : kmOver || dateOver ? "overdue" : kmSoon || dateSoon ? "soon" : "ok";
  return { plan, nextKm, remainingKm, nextDate, remainingDays, level, byKm: level === "overdue" ? kmOver : kmSoon, byDate: level === "overdue" ? dateOver : dateSoon };
}
