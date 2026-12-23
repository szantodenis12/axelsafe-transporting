/**
 * Centru de alerte — computed on the fly from the records (no alert table):
 * facturi clienți scadente/depășite, facturi transportatori de plătit, flotă (ITP, RCA …), angajați, parteneri (contracte, asigurare CMR, licență).
 * SERVER ONLY (takes a store).
 */
import { haversineKm, type LatLon } from "./geo";
import { DRIVEN_STATUS, estimateOdometer, planStatus } from "./fleet";
import { fmtInt } from "./format";
import { addDays, type CarrierData, type CarrierInvoiceData, type ClientData, type DriverData, type InvoiceData, type OrderData, type RouteData, type VehicleData } from "./kinds";
import { gpsStops, stopTime } from "./order-map";
import { computeProgress } from "./progress";
import { plannedUnloadMs } from "./trip";
import type { TmsRecord, TmsStore } from "./types";

/* Trip alert thresholds */
const POSITION_FRESH_H = 6; // a position older than this is stale
const STOP_RADIUS_KM = 1; // "same place"
const STOP_MIN_H = 3; // long stop
const NEAR_STOP_KM = 5; // a stop this close to a load/unload point is normal
const HOUR = 3_600_000;

export type AlertTab = "invoices" | "carrierInvoices" | "trips" | "fleet" | "drivers" | "carriers" | "clients";
export const ALERT_TABS: Record<AlertTab, string> = {
  invoices: "Facturi clienți",
  carrierInvoices: "Facturi transportatori",
  trips: "Curse",
  fleet: "Flotă",
  drivers: "Angajați",
  carriers: "Transportatori",
  clients: "Clienți",
};

export type Alert = {
  tab: AlertTab;
  level: "overdue" | "soon";
  title: string;
  /** Short label shown instead of the generic Depășit / În curând. */
  badge?: string;
  detail?: string;
  /** Data relevantă (scadență / expirare). */
  date: string;
  /** Zile până la dată (negativ = depășit). */
  days: number;
  href: string;
  /** Stable identity of the alert (survives day changes); used to dedupe auto-created tasks. Filled by computeAlerts. */
  key: string;
  /** Responsible user of the record, when known (trip alerts: the order's forwarder). */
  assignee?: { id?: string; name?: string };
};
type RawAlert = Omit<Alert, "key"> & { key?: string };

const todayIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
const diffDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export async function computeAlerts(store: TmsStore, opts: { invoiceSoonDays?: number } = {}): Promise<Alert[]> {
  const today = todayIso();
  const soon = opts.invoiceSoonDays ?? 3;
  const out: RawAlert[] = [];
  const [invoices, carrierInvoices, vehicles, drivers, carriers, clients] = await Promise.all([
    store.all<InvoiceData>("invoice"),
    store.all<CarrierInvoiceData>("carrier_invoice"),
    store.all<VehicleData>("vehicle"),
    store.all<DriverData>("driver"),
    store.all<CarrierData>("carrier"),
    store.all<ClientData>("client"),
  ]);

  for (const inv of invoices) {
    const d = inv.data;
    if (inv.status === "paid" || inv.status === "cancelled" || d.docType === "proforma" || !d.dueDate) continue;
    const days = diffDays(today, d.dueDate);
    if (days > soon) continue;
    out.push({
      tab: "invoices",
      level: days < 0 ? "overdue" : "soon",
      title: `${inv.number ?? "Factură"} · ${d.partnerName ?? ""}`.trim(),
      detail: `${(d.totals.total - (d.paid ?? 0)).toFixed(2)} ${d.currency} de încasat`,
      date: d.dueDate,
      days,
      href: `/admin/facturi/${inv.id}`,
    });
  }

  for (const inv of carrierInvoices) {
    const d = inv.data;
    if (inv.status === "paid" || !d.dueDate) continue;
    const days = diffDays(today, d.dueDate);
    if (days > soon) continue;
    out.push({
      tab: "carrierInvoices",
      level: days < 0 ? "overdue" : "soon",
      title: `${d.invoiceNumber} · ${d.partnerName ?? ""}`,
      detail: `${(d.totals.total - (d.paid ?? 0)).toFixed(2)} ${d.currency} de plătit`,
      date: d.dueDate,
      days,
      href: `/admin/facturi-transportatori/${inv.id}`,
    });
  }

  const dated = (tab: AlertTab, label: string, href: string, alerts: VehicleData["alerts"] | undefined) => {
    for (const a of alerts ?? []) {
      if (a.done || !a.expiry) continue;
      const days = diffDays(today, a.expiry);
      if (days > (a.daysBefore ?? 20)) continue;
      out.push({ tab, level: days < 0 ? "overdue" : "soon", title: `${a.type} · ${label}`, detail: a.notes, date: a.expiry, days, href });
    }
  };
  for (const v of vehicles) if (v.data.status !== "sold") dated("fleet", v.data.plate, `/admin/flota/${v.id}`, v.data.alerts);
  await maintenanceAlerts(store, vehicles, today, out);
  for (const p of drivers) if (p.data.active) {
    dated("drivers", p.data.name, `/admin/angajati/${p.id}`, p.data.alerts);
    if (p.data.licence?.expiry) dated("drivers", p.data.name, `/admin/angajati/${p.id}`, [{ id: "licence", type: "Permis de conducere", expiry: p.data.licence.expiry, daysBefore: 30 }]);
  }

  const partnerDates = (tab: AlertTab, name: string, href: string, items: [string, string | undefined][]) => {
    for (const [type, expiry] of items) {
      if (!expiry) continue;
      const days = diffDays(today, expiry);
      if (days > 30) continue;
      out.push({ tab, level: days < 0 ? "overdue" : "soon", title: `${type} · ${name}`, date: expiry, days, href });
    }
  };
  for (const c of carriers) {
    if (c.data.blocked || c.data.isOwnCompany) continue;
    partnerDates("carriers", c.data.name, `/admin/transportatori/${c.id}`, [
      ["Asigurare CMR", c.data.cmrInsurance?.expiry],
      ["Licență transport", c.data.licenceExpiry],
      ["Contract", c.data.contractExpiry],
    ]);
  }
  for (const c of clients) {
    if (c.data.blocked) continue;
    partnerDates("clients", c.data.name, `/admin/clienti/${c.id}`, [["Contract", c.data.contractExpiry]]);
  }

  out.push(...(await tripAlerts(store, today)));
  return out.map((a): Alert => ({ ...a, key: a.key ?? `${a.href}|${a.title}|${a.date}` })).sort((a, b) => a.days - b.days);
}

/** Maintenance plans (by km and / or months) of the fleet. Orders are loaded once, and only when some vehicle has a km plan. */
async function maintenanceAlerts(store: TmsStore, vehicles: TmsRecord<VehicleData>[], today: string, out: RawAlert[]): Promise<void> {
  const withPlans = vehicles.filter((v) => v.data.status !== "sold" && (v.data.maintenance?.length ?? 0) > 0);
  if (!withPlans.length) return;
  const needsKm = withPlans.some((v) => v.data.maintenance?.some((m) => m.everyKm));
  const orders = needsKm ? (await store.list<OrderData>("order", { status: [...DRIVEN_STATUS], limit: 5000 })).rows : [];
  for (const v of withPlans) {
    const km = needsKm ? estimateOdometer(v, orders).km : null;
    for (const plan of v.data.maintenance ?? []) {
      const st = planStatus(plan, km, today);
      if (st.level !== "soon" && st.level !== "overdue") continue;
      const parts: string[] = [];
      if (st.byKm && st.remainingKm != null && st.nextKm != null) parts.push(st.remainingKm < 0 ? `depășit cu ${fmtInt(-st.remainingKm)} km` : `mai sunt ${fmtInt(st.remainingKm)} km`, `scadent la ${fmtInt(st.nextKm)} km`);
      if (st.byDate && st.remainingDays != null && st.nextDate) parts.push(st.remainingDays < 0 ? `depășit cu ${-st.remainingDays} zile` : `mai sunt ${st.remainingDays} zile`);
      const dateBased = st.byDate && st.nextDate != null && st.remainingDays != null;
      out.push({
        tab: "fleet",
        level: st.level,
        title: `${plan.type} · ${v.data.plate}`,
        detail: parts.join(" · ") || plan.notes,
        date: dateBased ? (st.nextDate as string) : today,
        days: dateBased ? (st.remainingDays as number) : 0,
        href: `/admin/flota/${v.id}?tab=mentenanta`,
        key: `maint:${v.id}:${plan.id}`,
      });
    }
  }
}

const bucharest = (ms: number) => new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Bucharest" }); // 2026-12-04 08:00:00
const fmtDt = (ms: number) => { const t = bucharest(ms); return `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`; };
const fmtDur = (ms: number) => { const m = Math.round(ms / 60_000); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`; };

type OrderRec = TmsRecord<OrderData>;

/** Trip alerts for active orders, computed on the fly. Routes are only loaded for orders that have a routeId. */
async function tripAlerts(store: TmsStore, today: string): Promise<RawAlert[]> {
  const now = Date.now();
  const { rows } = await store.list<OrderData>("order", { status: ["pending", "in_progress", "loaded"], limit: 2000 });
  const orders: OrderRec[] = rows.filter((o) => {
    if (o.data.stops.length === 0) return false;
    if (o.status !== "pending") return true;
    const load = o.data.stops.find((s) => s.kind === "load");
    const t = load ? stopTime(load) : null;
    return t != null && t < now; // pending but the loading time has passed
  });
  const routeIds = [...new Set(orders.map((o) => o.data.routeId).filter((x): x is string => !!x))];
  const routes = new Map((routeIds.length ? await store.getMany<RouteData>(routeIds) : []).filter((r) => r.kind === "route").map((r) => [r.id, r.data]));

  const out: RawAlert[] = [];
  for (const o of orders) {
    const d = o.data;
    const num = o.number ?? "Comandă";
    const href = `/admin/comenzi/${o.id}`;
    const first = d.stops.find((s) => s.kind === "load");
    const last = [...d.stops].reverse().find((s) => s.kind === "unload");
    const detail = [`${first?.city ?? "?"} → ${last?.city ?? "?"}`, d.vehicle.plate].filter(Boolean).join(" · ");
    const planned = plannedUnloadMs(d);
    const date = planned != null ? bucharest(planned).slice(0, 10) : today;
    const days = diffDays(today, date);
    const push = (level: Alert["level"], badge: string, title: string) =>
      out.push({ tab: "trips", level, badge, title, detail, date, days, href, key: `trip:${o.id}:${badge}`, assignee: d.forwarderName || d.forwarderId ? { id: d.forwarderId, name: d.forwarderName } : undefined });

    if (planned != null && now > planned) {
      push("overdue", "Întârziat", `Sosire întârziată: ${num} — descărcare planificată ${fmtDt(planned)}`);
    }
    const lp = d.lastPosition;
    const lpAt = lp ? Date.parse(lp.at) : NaN;
    const hasPos = !!lp && Number.isFinite(lp.lat) && Number.isFinite(lp.lon) && Number.isFinite(lpAt);
    const fresh = hasPos && now - lpAt < POSITION_FRESH_H * HOUR;
    const moving = o.status === "in_progress" || o.status === "loaded";

    // Progress / ETA share their numbers with the order page (progress.ts): route geometry when saved, else straight lines.
    const geometry = d.routeId ? routes.get(d.routeId)?.geometry : undefined;
    const prog = fresh ? computeProgress({ d, geometry, route: d.routeId ? routes.get(d.routeId) : null, now }) : null;

    if (planned != null && now <= planned && prog && prog.marginMs != null && prog.status !== "on_time") {
      const late = prog.status === "late";
      push("soon", "Risc", `${num} · ${late ? "Sosire estimată după ora de descărcare" : "Risc de întârziere"}: ETA ${fmtDt(prog.etaMs)}, planificat ${fmtDt(planned)}${late ? ` (~${fmtDur(-prog.marginMs)} întârziere)` : ""}`);
    }

    if (moving && hasPos && !fresh) push("soon", "Fără semnal", `${num} · Fără poziție de ${Math.floor((now - lpAt) / HOUR)} ore`);

    if (moving && lp && fresh) {
      const here: LatLon = [lp.lat, lp.lon];
      // Long stop: trailing pings within 1 km of the last one, spanning ≥ 3 h, not at a load/unload point.
      const pts = d.positions ?? [];
      let since = lpAt;
      for (let i = pts.length - 1; i >= 0; i--) {
        if (haversineKm(here, [pts[i].lat, pts[i].lon]) > STOP_RADIUS_KM) break;
        since = Math.min(since, Date.parse(pts[i].at));
      }
      const atStop = gpsStops(d.stops).some((g) => haversineKm(here, g.pos) <= NEAR_STOP_KM);
      if (!atStop && lpAt - since >= STOP_MIN_H * HOUR) push("soon", "Oprit", `${num} · Oprire lungă: ${fmtDur(lpAt - since)} la același loc`);

      // Deviation: only once the truck is really under way (loaded, or the loading time has passed).
      const loadT = first ? stopTime(first) : null;
      if (o.status === "loaded" || (loadT != null && loadT < now)) {
        const off = prog?.offKm ?? null;
        const limit = prog?.offLimitKm ?? 0;
        const what = geometry && geometry.length >= 2 ? "traseul planificat" : "linia dintre opriri";
        if (off != null && off > limit) push("overdue", "Abatere", `${num} · Abatere de la rută: ~${Math.round(off)} km față de ${what}`);
      }
    }
  }
  return out;
}

export { addDays };
