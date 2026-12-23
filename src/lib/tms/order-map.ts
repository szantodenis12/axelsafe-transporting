/** Map data for orders: stop markers, route line, estimated truck position. Isomorphic, serialisable output. */
import type { OrderData, Stop } from "./kinds";
import { pointAlong, type LatLon } from "./geo";
import { parseGps } from "./maps";

const TZ = "Europe/Bucharest";

/** "2026-12-03" + "08:00" (Bucharest wall time) → epoch ms. */
export function stopTime(s: Pick<Stop, "date" | "time">): number | null {
  if (!s.date) return null;
  const guess = Date.parse(`${s.date}T${s.time && /^\d{1,2}:\d{2}/.test(s.time) ? s.time.slice(0, 5).padStart(5, "0") : "00:00"}:00Z`);
  if (Number.isNaN(guess)) return null;
  const shown = Date.parse(`${new Date(guess).toLocaleString("sv-SE", { timeZone: TZ }).replace(" ", "T")}Z`);
  return guess - (shown - guess);
}

export type GpsStop = { stop: Stop; index: number; pos: LatLon };
export const gpsStops = (stops: Stop[]): GpsStop[] =>
  stops.flatMap((stop, index) => {
    const pos = parseGps(stop.gps);
    return pos ? [{ stop, index, pos }] : [];
  });

export type OrderPosition = { lat: number; lon: number; real: boolean; at?: string };

/** Real position when reported, else an estimate from status + schedule (clamped), else null. */
export function orderPosition(d: Pick<OrderData, "stops" | "lastPosition">, status: string | undefined, now: number, geometry?: LatLon[]): OrderPosition | null {
  if (d.lastPosition && Number.isFinite(d.lastPosition.lat) && Number.isFinite(d.lastPosition.lon)) return { lat: d.lastPosition.lat, lon: d.lastPosition.lon, real: true, at: d.lastPosition.at };
  const g = gpsStops(d.stops);
  const loads = g.filter((x) => x.stop.kind === "load");
  const unloads = g.filter((x) => x.stop.kind === "unload");
  const first = loads[0] ?? g[0];
  const last = unloads[unloads.length - 1] ?? g[g.length - 1];
  if (!first || !last) return null;
  const at = (p: LatLon): OrderPosition => ({ lat: p[0], lon: p[1], real: false });
  if (!status || status === "pending") return at(first.pos);
  if (status === "unloaded" || status === "docs_pending") return at(last.pos);
  const path: LatLon[] = geometry && geometry.length >= 2 ? geometry : [...loads, ...unloads].map((x) => x.pos);
  const t0 = stopTime(first.stop);
  const t1 = stopTime(last.stop);
  const f = t0 != null && t1 != null && t1 > t0 ? Math.min(1, Math.max(0, (now - t0) / (t1 - t0))) : 0.5;
  const p = pointAlong(path, f);
  return p ? at(p) : null;
}

export const stopLabel = (s: Stop) => [s.company, s.city].filter(Boolean).join(" — ") || s.address;
export const stopWhen = (s: Stop) => [s.date ? s.date.split("-").reverse().join(".") : "", s.time ?? ""].filter(Boolean).join(" ");

/** The line to draw for an order: saved geometry, or straight segments through the stops with GPS. */
export function orderPath(d: Pick<OrderData, "stops">, geometry?: LatLon[]): LatLon[] {
  if (geometry && geometry.length >= 2) return geometry;
  const g = gpsStops(d.stops);
  return [...g.filter((x) => x.stop.kind === "load"), ...g.filter((x) => x.stop.kind === "unload")].map((x) => x.pos);
}
export const nowMs = () => Date.now();
