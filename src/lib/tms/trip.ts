/** Trip helpers shared by the order page and the trip alerts: next unloading stop, remaining distance, ETA. Isomorphic. */
import { haversineKm, type LatLon } from "./geo";
import type { OrderData, Stop } from "./kinds";
import { gpsStops, stopTime } from "./order-map";

/** Average truck speed used for ETAs (km/h). */
export const AVG_SPEED_KMH = 65;
/** Road distance ≈ straight line × this factor. */
export const ROAD_FACTOR = 1.25;

/** Next unloading stop (first one not done yet, else the last one) that has GPS. */
export function nextUnload(d: Pick<OrderData, "stops">): { stop: Stop; pos: LatLon } | null {
  const unloads = gpsStops(d.stops).filter((x) => x.stop.kind === "unload");
  const next = unloads.find((x) => !x.stop.doneAt) ?? unloads[unloads.length - 1];
  return next ? { stop: next.stop, pos: next.pos } : null;
}

/** Planned unloading time: the last unload stop's date + time (end of day when no time is given). */
export function plannedUnloadMs(d: Pick<OrderData, "stops">): number | null {
  const last = [...d.stops].reverse().find((s) => s.kind === "unload" && s.date);
  return last ? stopTime({ date: last.date, time: last.time || "23:59" }) : null;
}

export type TripEstimate = { remainingKm: number; etaMs: number };

/** Remaining road km (straight line × 1.25) from the last position to the next unloading stop, and the ETA at 65 km/h counted from the position time (never before `now`). */
export function tripEstimate(d: Pick<OrderData, "stops" | "lastPosition">, now: number): TripEstimate | null {
  const lp = d.lastPosition;
  const target = nextUnload(d);
  if (!lp || !target) return null;
  const at = Date.parse(lp.at);
  if (Number.isNaN(at)) return null;
  const remainingKm = haversineKm([lp.lat, lp.lon], target.pos) * ROAD_FACTOR;
  return { remainingKm, etaMs: Math.max(now, at + (remainingKm / AVG_SPEED_KMH) * 3_600_000) };
}
