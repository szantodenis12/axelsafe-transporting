/**
 * Geofence-driven order status — isomorphic, pure (no I/O). The server side is `auto-status.ts` (`applyPositionToOrder`).
 *
 * Rules (stops without GPS coordinates are ignored; "inside" = distance ≤ radius, default 2 km):
 *  1. pending → in_progress: the truck enters a loading stop's radius.
 *  2. (pending | in_progress) → loaded: the truck LEFT the last loading stop's radius after having been inside it.
 *     Fallback when no entry was ever seen (GPS gaps): the loading time + 2 h has passed, the truck is ≥ 25 km from the last
 *     loading stop and at least 25 km closer to the last unloading stop than that loading stop is. Loading stops get `doneAt`.
 *  3. loaded → unloaded: the truck is inside the LAST unloading stop's radius and either it left again after ≥ 15 min inside,
 *     or it has been inside ≥ 30 min. Unloading stops get `doneAt`. (in_progress → unloaded is allowed only when no loading
 *     stop has GPS, so "loaded" can never be proven.)
 *  Never backwards, never beyond "unloaded" (docs_pending / done stay manual); cancelled / done / locked orders are not touched.
 */
import { haversineKm } from "./geo";
import type { OrderData, Stop } from "./kinds";
import { gpsStops, stopTime } from "./order-map";

export const DEFAULT_RADIUS_KM = 2;
export const MIN_UNLOAD_EXIT_MS = 15 * 60_000;
export const MIN_UNLOAD_INSIDE_MS = 30 * 60_000;
export const LOAD_FALLBACK_AFTER_MS = 2 * 3_600_000;
export const LOAD_FALLBACK_KM = 25;

export type GeoState = NonNullable<OrderData["geo"]>;
export type GeoPosition = { lat: number; lon: number; at: string; accuracy?: number };
export type GeoOrder = { status?: string | null; stops: Stop[]; geo?: GeoState; loadedAt?: string; unloadedAt?: string };
export type GeoStatus = "pending" | "in_progress" | "loaded" | "unloaded";
export type GeoTransition = { from: GeoStatus; to: GeoStatus };

export type GeoResult = {
  status: string;
  geo: GeoState;
  transitions: GeoTransition[];
  /** stop index → ISO time to store as `doneAt`. */
  doneAt: Record<number, string>;
  arrivedLoadingAt?: string;
  arrivedUnloadingAt?: string;
  loadedAt?: string;
  unloadedAt?: string;
};

const AUTO: string[] = ["pending", "in_progress", "loaded"];

/** Feeds one position into the geofence state machine. Pure: returns the new state and the status transitions it implies. */
export function stepGeofence(order: GeoOrder, pos: GeoPosition, radiusKm = DEFAULT_RADIUS_KM): GeoResult {
  const at = Date.parse(pos.at);
  const geo: GeoState = { enter: { ...order.geo?.enter }, exit: { ...order.geo?.exit } };
  const result: GeoResult = { status: order.status ?? "pending", geo, transitions: [], doneAt: {} };
  if (Number.isNaN(at) || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lon)) return result;
  // A position less precise than the radius says nothing about being inside / outside.
  if (pos.accuracy != null && pos.accuracy > radiusKm * 1000) return result;
  const enter = geo.enter!;
  const exit = geo.exit!;
  const stops = gpsStops(order.stops);
  const here: [number, number] = [pos.lat, pos.lon];
  const isoAt = new Date(at).toISOString();

  const inside = new Set<number>();
  for (const g of stops) {
    const k = String(g.index);
    if (haversineKm(here, g.pos) <= radiusKm) {
      inside.add(g.index);
      if (!enter[k]) enter[k] = isoAt;
      delete exit[k];
    } else if (enter[k] && !exit[k]) exit[k] = isoAt;
  }

  let status = result.status;
  if (!AUTO.includes(status)) return result;
  const move = (to: GeoStatus) => {
    result.transitions.push({ from: status as GeoStatus, to });
    status = to;
  };
  const loads = stops.filter((g) => g.stop.kind === "load");
  const unloads = stops.filter((g) => g.stop.kind === "unload");
  const lastLoad = loads[loads.length - 1];
  const lastUnload = unloads[unloads.length - 1];

  for (const g of loads) if (inside.has(g.index) && !result.arrivedLoadingAt) result.arrivedLoadingAt = enter[String(g.index)];

  // 1. entering a loading stop
  if (status === "pending" && loads.some((g) => inside.has(g.index))) move("in_progress");

  // 2. leaving the last loading stop
  if ((status === "pending" || status === "in_progress") && lastLoad) {
    const k = String(lastLoad.index);
    let left = !!enter[k] && !!exit[k];
    if (!left && !enter[k] && lastUnload) {
      const t = stopTime({ date: lastLoad.stop.dateTo || lastLoad.stop.date, time: lastLoad.stop.timeTo || lastLoad.stop.time });
      const fromLoad = haversineKm(here, lastLoad.pos);
      const loadToUnload = haversineKm(lastLoad.pos, lastUnload.pos);
      const toUnload = haversineKm(here, lastUnload.pos);
      left = t != null && at > t + LOAD_FALLBACK_AFTER_MS && fromLoad >= LOAD_FALLBACK_KM && toUnload <= loadToUnload - LOAD_FALLBACK_KM;
    }
    if (left) {
      if (status === "pending") move("in_progress");
      move("loaded");
      for (const g of loads) result.doneAt[g.index] = order.stops[g.index].doneAt ?? exit[String(g.index)] ?? isoAt;
      result.loadedAt = order.loadedAt ?? exit[k] ?? isoAt;
    }
  }

  // 3. unloading
  const canUnload = status === "loaded" || (status === "in_progress" && loads.length === 0);
  if (canUnload && lastUnload) {
    const k = String(lastUnload.index);
    const entered = enter[k] ? Date.parse(enter[k]) : NaN;
    if (!Number.isNaN(entered)) {
      result.arrivedUnloadingAt = enter[k];
      const exited = exit[k] ? Date.parse(exit[k]) : NaN;
      const done = (!Number.isNaN(exited) && exited - entered >= MIN_UNLOAD_EXIT_MS) || (inside.has(lastUnload.index) && at - entered >= MIN_UNLOAD_INSIDE_MS);
      if (done) {
        if (status === "in_progress") move("loaded");
        move("unloaded");
        const end = !Number.isNaN(exited) ? exit[k] : isoAt;
        for (const g of unloads) result.doneAt[g.index] = order.stops[g.index].doneAt ?? (g.index === lastUnload.index ? end : (exit[String(g.index)] ?? end));
        result.unloadedAt = order.unloadedAt ?? end;
        if (!order.loadedAt && !result.loadedAt) result.loadedAt = enter[k];
      }
    }
  }
  result.status = status;
  return result;
}

/** Replays a position history (oldest → newest) from scratch: the status the geofences would give now. Used for the demo / "suggested by GPS". */
export function replayGeofence(order: GeoOrder, positions: GeoPosition[], radiusKm = DEFAULT_RADIUS_KM): GeoResult {
  let cur: GeoOrder = { ...order, geo: undefined };
  let last: GeoResult = { status: order.status ?? "pending", geo: {}, transitions: [], doneAt: {} };
  const all: GeoTransition[] = [];
  for (const p of [...positions].sort((a, b) => a.at.localeCompare(b.at))) {
    last = stepGeofence(cur, p, radiusKm);
    all.push(...last.transitions);
    cur = { ...cur, status: last.status, geo: last.geo };
  }
  return { ...last, transitions: all };
}
