/** Builders for the dashboard "Curse în desfășurare" map and "Azi pe camion" table (server-side, plain output). */
import { fmtAgo } from "@/lib/tms/format";
import type { LatLon } from "@/lib/tms/geo";
import type { OrderData, OrderStatus, RouteData, Stop } from "@/lib/tms/kinds";
import { computeProgress, fmtEta, TRIP_STATUS_LABEL, TRIP_STATUS_TONE, type TripProgress } from "@/lib/tms/progress";
import { gpsStops, orderPath, orderPosition, stopLabel, stopTime, stopWhen } from "@/lib/tms/order-map";
import { statusOf, type Tone } from "@/lib/tms/status";
import type { TmsRecord } from "@/lib/tms/types";

export const ACTIVE_STATUSES: OrderStatus[] = ["pending", "in_progress", "loaded", "unloaded", "docs_pending"];

export type LiveMarker = { id: string; lat: number; lon: number; kind: "load" | "unload" | "truck"; label: string; details: string[]; href: string; hrefLabel: string; tone: Tone; live?: boolean };
export type LiveOrder = { id: string; status: string; statusLabel: string; tone: Tone; markers: LiveMarker[]; line: LatLon[]; hasRoute: boolean };

type Order = TmsRecord<OrderData>;

/** Progress of an order in transit, from the last real position (cached live ETA when present). */
const progressOf = (o: Order, routes: Map<string, RouteData>, now: number): TripProgress | null => {
  if (o.status !== "in_progress" && o.status !== "loaded" && o.status !== "pending") return null;
  const route = o.data.routeId ? routes.get(o.data.routeId) : undefined;
  return computeProgress({ d: o.data, geometry: route?.geometry, route, now });
};
const progressLine = (p: TripProgress) => `Parcurs ${p.pct}%${p.estimate ? " (estimativ)" : ""} · ETA ${fmtEta(p.etaMs)}${p.status ? ` · ${TRIP_STATUS_LABEL[p.status]}` : ""}`;

export function buildLiveOrders(orders: Order[], routes: Map<string, RouteData>, carriers: Map<string, string>, now: number): LiveOrder[] {
  const out: LiveOrder[] = [];
  for (const o of orders) {
    if (!ACTIVE_STATUSES.includes((o.status ?? "pending") as OrderStatus)) continue;
    const d = o.data;
    const st = statusOf("order", o.status);
    const href = `/admin/comenzi/${o.id}`;
    const geometry = d.routeId ? routes.get(d.routeId)?.geometry : undefined;
    const markers: LiveMarker[] = gpsStops(d.stops).map(({ stop, index, pos }) => ({
      id: `${o.id}:s${index}`,
      lat: pos[0],
      lon: pos[1],
      kind: stop.kind,
      label: `${o.number ?? "Comandă"} · ${stop.kind === "load" ? "Încărcare" : "Descărcare"}`,
      details: [stopLabel(stop), stopWhen(stop)].filter(Boolean),
      href,
      hrefLabel: "Deschide comanda",
      tone: st.tone,
    }));
    if (!markers.length) continue;
    const pos = orderPosition(d, o.status, now, geometry);
    const carrier = (d.carrierId && carriers.get(d.carrierId)) || (d.transportType === "road_own_fleet" ? "Flotă proprie" : "—");
    const prog = pos?.real ? progressOf(o, routes, now) : null;
    if (pos) {
      markers.push({
        id: `${o.id}:truck`,
        lat: pos.lat,
        lon: pos.lon,
        kind: "truck",
        label: d.vehicle.plate ? `Camion ${d.vehicle.plate}` : "Camion",
        details: [`Comanda ${o.number ?? ""}`.trim(), `Transportator: ${carrier}`, `Status: ${st.label}`, ...(prog ? [progressLine(prog)] : []), pos.real ? `Poziție reală · actualizată ${fmtAgo(pos.at)}` : "Poziție estimată"],
        href,
        hrefLabel: "Deschide comanda",
        tone: st.tone,
        live: pos.real,
      });
    }
    out.push({ id: o.id, status: o.status ?? "pending", statusLabel: st.label, tone: st.tone, markers, line: orderPath(d, geometry), hasRoute: !!geometry });
  }
  return out;
}

/* ───────── Azi pe camion ───────── */

export type TruckRow = { key: string; plate: string; carrier: string; orderId: string; orderNumber: string; doing: string; status: string; sort: number; progress?: { pct: number; eta: string; tone: "green" | "amber" | "red" | "blue"; label: string; estimate: boolean } };

const hhmm = (s: Stop) => (s.time ? s.time.slice(0, 5) : "");
const dmy = (iso: string) => iso.split("-").reverse().join(".");

/** Order's next relevant stop (first stop not yet "done" and still ahead, else null). */
function nextStop(d: OrderData, now: number): Stop | null {
  const upcoming = d.stops.filter((s) => !s.doneAt).map((s) => ({ s, t: stopTime(s) })).filter((x) => x.t != null && x.t >= now - 3 * 3600_000).sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  return upcoming[0]?.s ?? null;
}

function describe(o: Order, today: string, now: number): { doing: string; sort: number; rank: number } {
  const d = o.data;
  const status = o.status ?? "pending";
  const loadToday = d.stops.find((s) => s.kind === "load" && s.date === today);
  const unloadToday = d.stops.find((s) => s.kind === "unload" && s.date === today);
  const lastUnload = [...d.stops].reverse().find((s) => s.kind === "unload") ?? d.stops[d.stops.length - 1];
  const firstLoad = d.stops.find((s) => s.kind === "load") ?? d.stops[0];
  const t = (s?: Stop) => (s ? (stopTime(s) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER);
  const at = (s: Stop) => `${hhmm(s) ? ` la ${hhmm(s)}` : ""}`;
  if (status === "pending" && loadToday) return { doing: `Încarcă în ${loadToday.city}${at(loadToday)}`, sort: t(loadToday), rank: 0 };
  if (unloadToday && status !== "unloaded" && status !== "docs_pending") return { doing: `Descarcă în ${unloadToday.city}${at(unloadToday)}`, sort: t(unloadToday), rank: 0 };
  if (loadToday && status === "in_progress") return { doing: `Încarcă în ${loadToday.city}${at(loadToday)}`, sort: t(loadToday), rank: 0 };
  if (status === "in_progress" || status === "loaded") {
    const nx = nextStop(d, now);
    return { doing: `Pe drum spre ${(nx?.kind === "unload" ? nx : lastUnload)?.city ?? "destinație"}`, sort: t(lastUnload), rank: 1 };
  }
  if (status === "pending") {
    return { doing: firstLoad ? `Încarcă în ${firstLoad.city}${firstLoad.date ? ` pe ${dmy(firstLoad.date)}` : ""}${at(firstLoad)}` : "Programată", sort: t(firstLoad), rank: 2 };
  }
  // unloaded / docs_pending / done: truck is free
  const since = d.unloadedAt?.slice(0, 10) ?? lastUnload?.date ?? today;
  return { doing: `Liber din ${dmy(since)}${lastUnload?.city ? ` în ${lastUnload.city}` : ""}`, sort: t(lastUnload), rank: 3 };
}

/** One row per truck: today's activity; when nothing happens today, trucks with a stop in the next 3 days. */
export function buildTruckRows(orders: Order[], carriers: Map<string, string>, today: string, plusDays: (d: string, n: number) => string, now: number, routes: Map<string, RouteData> = new Map()): { rows: TruckRow[]; upcoming: boolean } {
  const live = orders.filter((o) => (o.status ?? "pending") !== "cancelled" && o.status !== "no_invoice");
  const rowProgress = (o: Order): TruckRow["progress"] => {
    if (o.status !== "in_progress" && o.status !== "loaded") return undefined;
    const p = progressOf(o, routes, now);
    return p ? { pct: p.pct, eta: fmtEta(p.etaMs), tone: p.status ? TRIP_STATUS_TONE[p.status] : "blue", label: p.status ? TRIP_STATUS_LABEL[p.status] : "", estimate: p.estimate } : undefined;
  };
  const build = (pred: (o: Order) => boolean, ref: string): TruckRow[] => {
    const best = new Map<string, { o: Order; x: ReturnType<typeof describe> }>();
    for (const o of live.filter(pred)) {
      const key = o.data.vehicle.plate?.trim().toUpperCase() || `order:${o.id}`;
      const x = describe(o, ref, now);
      const cur = best.get(key);
      if (!cur || x.rank < cur.x.rank || (x.rank === cur.x.rank && x.sort < cur.x.sort)) best.set(key, { o, x });
    }
    return [...best.entries()]
      .map(([key, { o, x }]) => ({ key, plate: o.data.vehicle.plate?.trim() || "—", carrier: (o.data.carrierId && carriers.get(o.data.carrierId)) || (o.data.transportType === "road_own_fleet" ? "Flotă proprie" : "—"), orderId: o.id, orderNumber: o.number ?? "—", doing: x.doing, status: o.status ?? "pending", sort: x.sort, progress: rowProgress(o) }))
      .sort((a, b) => a.sort - b.sort);
  };
  const stopOn = (o: Order, from: string, to: string) => o.data.stops.some((s) => s.date && s.date >= from && s.date <= to);
  const today_ = build((o) => ACTIVE_STATUSES.includes((o.status ?? "pending") as OrderStatus) || stopOn(o, today, today), today);
  if (today_.length) return { rows: today_, upcoming: false };
  const end = plusDays(today, 3);
  return { rows: build((o) => stopOn(o, today, end), today), upcoming: true };
}
