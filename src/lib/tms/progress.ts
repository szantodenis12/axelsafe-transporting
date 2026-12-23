/**
 * Trip progress + ETA — isomorphic, pure (no I/O). Used by the order page, the dashboard, the orders list and the trip alerts.
 *
 * Progress: the position is projected on the route polyline (saved route geometry; without one, straight segments through
 * the stops with GPS × ROAD_FACTOR, flagged `estimate`). km done = distance along the path up to the projection,
 * remaining = path length − done, percent = done / total. `offKm` = distance from the position to the path.
 *
 * ETA: remaining km / driving speed + EU driving rules (see `driveDurationMs`), counted from the position time (never before `now`).
 * A cached live ETA (order.eta, from trip-live.ts) replaces the formula result while it is fresh.
 *
 * Status vs the unloading window: margin = planned − ETA; < 0 → late, < 1 h → risk, otherwise on time.
 */
import { haversineKm, type LatLon } from "./geo";
import type { OrderData, RouteData } from "./kinds";
import { orderPath, stopTime } from "./order-map";
import { plannedUnloadMs, ROAD_FACTOR } from "./trip";

/** Pure driving speed used when the route has no duration (km/h). */
export const DRIVING_SPEED_KMH = 70;
/** EU 561/2006, simplified: 45 min break after 4.5 h of driving, 11 h daily rest after 9 h of driving. */
export const BREAK_AFTER_H = 4.5;
export const BREAK_H = 0.75;
export const DAILY_DRIVE_H = 9;
export const DAILY_REST_H = 11;
/** Margin under which the trip is "at risk". */
export const RISK_MARGIN_MS = 3_600_000;
/** Live ETA cache lifetime. */
export const ETA_CACHE_MS = 15 * 60_000;
/** Positions older than this are stale (no signal). */
export const POSITION_FRESH_MS = 6 * 3_600_000;
/** Off-route limits (km). */
export const ROUTE_DEVIATION_KM = 30;
export const LINE_DEVIATION_KM = 60;

/** Elapsed time for `driveH` hours of pure driving, including the mandatory breaks and daily rests (driver assumed rested at the start). */
export function driveDurationMs(driveH: number): number {
  if (!(driveH > 0)) return 0;
  const rests = Math.ceil(driveH / DAILY_DRIVE_H) - 1;
  const breaks = Math.max(0, Math.ceil(driveH / BREAK_AFTER_H) - 1 - rests);
  return (driveH + breaks * BREAK_H + rests * DAILY_REST_H) * 3_600_000;
}

/** Driving speed: the saved route's own average (truck profile) when known, clamped to a sane range. */
export function drivingSpeedKmh(route?: Pick<RouteData, "distanceKm" | "durationMin" | "approximate"> | null): number {
  if (route?.distanceKm && route.durationMin && route.durationMin > 0 && !route.approximate) {
    return Math.min(85, Math.max(55, route.distanceKm / (route.durationMin / 60)));
  }
  return DRIVING_SPEED_KMH;
}

type Proj = { alongKm: number; offKm: number; totalKm: number };

/** Nearest point of the polyline to `p`: km along the path, distance to the path, path length (all haversine-based). */
export function projectOnPath(p: LatLon, path: LatLon[]): Proj | null {
  if (path.length < 2) return null;
  const k = Math.cos((p[0] * Math.PI) / 180);
  const R = 6371;
  const rad = Math.PI / 180;
  let acc = 0;
  let best: Proj = { alongKm: 0, offKm: Infinity, totalKm: 0 };
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = haversineKm(a, b);
    const ax = (a[1] - p[1]) * rad * k * R, ay = (a[0] - p[0]) * rad * R;
    const bx = (b[1] - p[1]) * rad * k * R, by = (b[0] - p[0]) * rad * R;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, (-ax * dx - ay * dy) / len2));
    const off = Math.hypot(ax + t * dx, ay + t * dy);
    if (off < best.offKm) best = { alongKm: acc + seg * t, offKm: off, totalKm: 0 };
    acc += seg;
  }
  best.totalKm = acc;
  return best;
}

export type TripStatus = "on_time" | "risk" | "late";
export const TRIP_STATUS_LABEL: Record<TripStatus, string> = { on_time: "La timp", risk: "Risc", late: "Întârziere" };
export const TRIP_STATUS_TONE: Record<TripStatus, "green" | "amber" | "red"> = { on_time: "green", risk: "amber", late: "red" };

export type TripProgress = {
  /** 0–100, rounded. */
  pct: number;
  doneKm: number;
  remainingKm: number;
  totalKm: number;
  /** Distance from the planned path (km). */
  offKm: number;
  /** Off-route limit applicable to this path (km). */
  offLimitKm: number;
  /** No saved route: straight lines through the stops × 1.25 ("estimativ"). */
  estimate: boolean;
  positionAt: number;
  positionFresh: boolean;
  /** Estimated arrival at the last unloading stop (epoch ms). */
  etaMs: number;
  /** "ors" etc. when a live ETA from the cache was used, "formulă" otherwise. */
  etaSource: string;
  plannedMs: number | null;
  /** planned − ETA (ms); null without a planned time. */
  marginMs: number | null;
  status: TripStatus | null;
};

export type ProgressInput = {
  d: Pick<OrderData, "stops" | "lastPosition" | "eta">;
  geometry?: LatLon[];
  route?: Pick<RouteData, "distanceKm" | "durationMin" | "approximate"> | null;
  now: number;
};

/** Progress of the trip from the last known position, or null when there is no position or no path. */
export function computeProgress({ d, geometry, route, now }: ProgressInput): TripProgress | null {
  const lp = d.lastPosition;
  if (!lp || !Number.isFinite(lp.lat) || !Number.isFinite(lp.lon)) return null;
  const at = Date.parse(lp.at);
  if (Number.isNaN(at)) return null;
  const real = !!geometry && geometry.length >= 2;
  const path = real ? geometry : orderPath(d, undefined);
  const proj = projectOnPath([lp.lat, lp.lon], path);
  if (!proj || proj.totalKm <= 0) return null;
  const f = real ? 1 : ROAD_FACTOR;
  const totalKm = proj.totalKm * f;
  const doneKm = proj.alongKm * f;
  const remainingKm = Math.max(0, totalKm - doneKm);

  const speed = drivingSpeedKmh(real ? route : null);
  let etaMs = Math.max(now, at + driveDurationMs(remainingKm / speed));
  let etaSource = "formulă";
  const cached = d.eta;
  if (cached) {
    const c = Date.parse(cached.at);
    const e = Date.parse(cached.etaIso);
    if (Number.isFinite(c) && Number.isFinite(e) && now - c < ETA_CACHE_MS && c >= at - ETA_CACHE_MS) {
      etaMs = Math.max(now, e);
      etaSource = cached.source;
    }
  }
  const plannedMs = plannedUnloadMs(d);
  const marginMs = plannedMs == null ? null : plannedMs - etaMs;
  const status: TripStatus | null = marginMs == null ? null : marginMs < 0 ? "late" : marginMs < RISK_MARGIN_MS ? "risk" : "on_time";
  return {
    pct: Math.min(100, Math.max(0, Math.round((doneKm / totalKm) * 100))),
    doneKm,
    remainingKm,
    totalKm,
    offKm: proj.offKm,
    offLimitKm: real ? ROUTE_DEVIATION_KM : LINE_DEVIATION_KM,
    estimate: !real,
    positionAt: at,
    positionFresh: now - at < POSITION_FRESH_MS,
    etaMs,
    etaSource,
    plannedMs,
    marginMs,
    status,
  };
}

const TZ = "Europe/Bucharest";
/** "24.12 08:30" in Romanian format, Bucharest time. */
export const fmtEta = (ms: number) => {
  const t = new Date(ms).toLocaleString("sv-SE", { timeZone: TZ });
  return `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)} ${t.slice(11, 16)}`;
};

/** Loading time of the first load stop (ms) — used by callers that need "is the truck under way yet". */
export const firstLoadMs = (d: Pick<OrderData, "stops">): number | null => {
  const s = d.stops.find((x) => x.kind === "load");
  return s ? stopTime(s) : null;
};
