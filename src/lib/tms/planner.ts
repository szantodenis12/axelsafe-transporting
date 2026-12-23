/** Per-truck timeline: bars (orders), free intervals and return ("retur") suggestions. Pure + isomorphic. */
import { haversineKm, type LatLon } from "./geo";
import type { OrderData, QuoteData, Stop } from "./kinds";
import { parseGps } from "./maps";
import { stopTime } from "./order-map";
import { ROAD_FACTOR } from "./trip";
import type { TmsRecord } from "./types";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
/** Gaps shorter than this are not shown as "Liber". */
export const MIN_FREE_MS = 4 * HOUR_MS;

export type Bar = {
  order: TmsRecord<OrderData>;
  start: number;
  end: number;
  from: string;
  to: string;
  /** Last unloading place (where the truck is afterwards). */
  endStop?: Stop;
  lane: number;
};

export type Free = { start: number; end: number; /** where the truck is when the interval starts (previous unloading) */ at?: Stop; /** true when `end` is just the end of the visible range */ open: boolean };

export type Suggestion = {
  kind: "quote" | "order";
  id: string;
  number?: string;
  from: string;
  to: string;
  loadMs: number;
  /** Road km estimate from the previous unloading to this pickup; null when not computable. */
  km: number | null;
  match: "gps" | "city" | "country";
  href: string;
};

const placeOf = (s?: Pick<Stop, "city" | "country">) => (s ? [s.city, s.country && s.country !== "RO" ? `(${s.country})` : ""].filter(Boolean).join(" ") : "?");

export const orderSpan = (d: Pick<OrderData, "stops">): { start: number; end: number; first?: Stop; last?: Stop } | null => {
  const dated = d.stops.filter((s) => s.date);
  if (!dated.length) return null;
  const loads = dated.filter((s) => s.kind === "load");
  const unloads = dated.filter((s) => s.kind === "unload");
  const startStops = loads.length ? loads : dated;
  const endStops = unloads.length ? unloads : dated;
  const startMs = startStops.map((s) => stopTime({ date: s.date, time: s.time || "00:00" })).filter((x): x is number => x != null);
  const endMs = endStops.map((s) => stopTime({ date: s.dateTo || s.date, time: s.timeTo || s.time || "23:59" })).filter((x): x is number => x != null);
  if (!startMs.length || !endMs.length) return null;
  const start = Math.min(...startMs);
  const end = Math.max(...endMs, start + HOUR_MS);
  const first = [...startStops].sort((a, b) => (stopTime(a) ?? 0) - (stopTime(b) ?? 0))[0];
  const last = [...endStops].sort((a, b) => (stopTime({ date: b.date, time: b.time || "23:59" }) ?? 0) - (stopTime({ date: a.date, time: a.time || "23:59" }) ?? 0))[0];
  return { start, end, first, last };
};

/** Bars of one truck, sorted, with overlap lanes assigned. */
export function truckBars(orders: TmsRecord<OrderData>[]): Bar[] {
  const bars: Bar[] = [];
  for (const o of orders) {
    const span = orderSpan(o.data);
    if (!span) continue;
    bars.push({ order: o, start: span.start, end: span.end, from: placeOf(span.first), to: placeOf(span.last), endStop: span.last, lane: 0 });
  }
  bars.sort((a, b) => a.start - b.start);
  const laneEnds: number[] = [];
  for (const b of bars) {
    let lane = laneEnds.findIndex((e) => e <= b.start);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = b.end;
    b.lane = lane;
  }
  return bars;
}

/** Free intervals of a truck inside [from, to]. `from` should already be max(range start, now). */
export function freeIntervals(bars: Bar[], from: number, to: number): Free[] {
  const out: Free[] = [];
  const sorted = [...bars].sort((a, b) => a.start - b.start);
  let cursor = from;
  let at: Stop | undefined;
  // location after the last bar that ended before `from`
  for (const b of sorted) if (b.end <= from && b.endStop) at = b.endStop;
  let latestEnd = -Infinity;
  for (const b of sorted) {
    if (b.end <= from) continue;
    if (b.start > cursor && b.start - cursor >= MIN_FREE_MS) out.push({ start: cursor, end: Math.min(b.start, to), at, open: false });
    if (b.end >= latestEnd) {
      latestEnd = b.end;
      at = b.endStop ?? at;
    }
    cursor = Math.max(cursor, b.end);
    if (cursor >= to) return out.filter((f) => f.end > f.start);
  }
  if (to - cursor >= MIN_FREE_MS) out.push({ start: cursor, end: to, at, open: true });
  return out.filter((f) => f.end > f.start);
}

export const fmtSpan = (ms: number) => {
  const h = Math.round(ms / HOUR_MS);
  if (h < 24) return `${h} h`;
  const d = Math.floor(h / 24);
  const r = h % 24;
  return `${d} ${d === 1 ? "zi" : "zile"}${r ? ` ${r} h` : ""}`;
};

type Candidate = { kind: "quote" | "order"; id: string; number?: string; stops: Stop[] };

/** Open quotes / unassigned pending orders as return candidates. */
export function returnCandidates(quotes: TmsRecord<QuoteData>[], orders: TmsRecord<OrderData>[]): Candidate[] {
  const out: Candidate[] = [];
  for (const q of quotes) {
    if (q.status !== "available" && q.status !== "offered") continue;
    if (q.data.orderId) continue;
    out.push({ kind: "quote", id: q.id, number: q.number, stops: q.data.stops ?? [] });
  }
  for (const o of orders) {
    if (o.status !== "pending" || o.data.vehicle?.vehicleId || o.data.vehicle?.plate || o.data.carrierId || o.data.carrier?.partnerId) continue;
    out.push({ kind: "order", id: o.id, number: o.number, stops: o.data.stops ?? [] });
  }
  return out;
}

/** Return suggestions for one free interval: loading inside the interval, nearest to where the truck unloaded first. */
export function suggestReturns(free: Free, cands: Candidate[], limit = 4): Suggestion[] {
  if (!free.at) return [];
  const origin: LatLon | null = parseGps(free.at.gps);
  const out: Suggestion[] = [];
  for (const c of cands) {
    const load = c.stops.find((s) => s.kind === "load" && s.date);
    if (!load) continue;
    const loadMs = stopTime({ date: load.date, time: load.time || "00:00" });
    if (loadMs == null || loadMs < free.start || loadMs > free.end) continue;
    const unload = [...c.stops].reverse().find((s) => s.kind === "unload");
    const pos = parseGps(load.gps);
    let km: number | null = null;
    let match: Suggestion["match"] | null = null;
    if (origin && pos) {
      km = Math.round(haversineKm(origin, pos) * ROAD_FACTOR);
      match = "gps";
    } else if (free.at.city && load.city && free.at.city.toLowerCase() === load.city.toLowerCase() && free.at.country === load.country) {
      km = 0;
      match = "city";
    } else if (free.at.country && free.at.country === load.country) match = "country";
    if (!match) continue;
    out.push({ kind: c.kind, id: c.id, number: c.number, from: placeOf(load), to: placeOf(unload), loadMs, km, match, href: c.kind === "quote" ? `/admin/cotatii/${c.id}` : `/admin/comenzi/${c.id}` });
  }
  out.sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || a.loadMs - b.loadMs);
  return out.slice(0, limit);
}
