/**
 * Automatic order status from the truck position — SERVER ONLY (writes through the store).
 *
 * `applyPositionToOrder(store, order, position)` is the single entry point for every position source:
 * the driver page (`sendTruckPosition`) today, a GPS provider webhook / poller (Webfleet, rFMS, …) later.
 * It stores the position (lastPosition + positions[≤300]), runs the geofence rules (geofence.ts) and, when the setting is on
 * and the order is not locked / finished, applies the status changes with actor "Sistem (GPS)".
 */
import { ORDER_STATUS, type OrderData } from "./kinds";
import { isLocked } from "./lock";
import { replayGeofence, stepGeofence, type GeoResult, type GeoTransition, DEFAULT_RADIUS_KM } from "./geofence";
import { getSetting } from "./settings";
import type { Actor, TmsRecord, TmsStore } from "./types";

export const GPS_ACTOR: Actor = { id: null, name: "Sistem (GPS)" };
export const MAX_POSITIONS = 300;

export type GpsAutoStatusSetting = { enabled: boolean; radiusKm: number };
export const DEFAULT_GPS_AUTO_STATUS: GpsAutoStatusSetting = { enabled: true, radiusKm: DEFAULT_RADIUS_KM };

export async function getGpsAutoStatus(store: TmsStore): Promise<GpsAutoStatusSetting> {
  const s = await getSetting<Partial<GpsAutoStatusSetting>>(store, "gps_auto_status", DEFAULT_GPS_AUTO_STATUS);
  const r = Number(s.radiusKm);
  return { enabled: s.enabled !== false, radiusKm: Number.isFinite(r) && r > 0 ? Math.min(25, Math.max(0.2, r)) : DEFAULT_RADIUS_KM };
}

export type IncomingPosition = { lat: number; lon: number; at?: string; accuracy?: number; source?: "driver" | "provider" };
export type ApplyOptions = {
  /** Who is credited for storing the position (history). Default: the GPS actor. */
  actor?: Actor;
  /** Event written for the first position of the day. */
  firstOfDayMessage?: string;
  settings?: GpsAutoStatusSetting;
};
export type ApplyResult = { record: TmsRecord<OrderData>; transitions: GeoTransition[]; at: string };

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
const label = (s: string) => ORDER_STATUS[s as keyof typeof ORDER_STATUS] ?? s;
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

export async function applyPositionToOrder(store: TmsStore, order: TmsRecord<OrderData>, input: IncomingPosition, opts: ApplyOptions = {}): Promise<ApplyResult> {
  const settings = opts.settings ?? (await getGpsAutoStatus(store));
  const at = input.at && !Number.isNaN(Date.parse(input.at)) ? new Date(input.at).toISOString() : new Date().toISOString();
  const point = { lat: round6(input.lat), lon: round6(input.lon), at, ...(input.accuracy !== undefined ? { accuracy: Math.round(input.accuracy) } : {}) };
  const d = order.data;
  const positions = [...(d.positions ?? []), point].slice(-MAX_POSITIONS);
  // Only the newest position becomes lastPosition (a provider may deliver a backlog out of order).
  const newest = !d.lastPosition || Date.parse(d.lastPosition.at) <= Date.parse(at);

  const auto = settings.enabled && !isLocked("order", order);
  const geoRes: GeoResult | null = auto ? stepGeofence({ status: order.status, stops: d.stops, geo: d.geo, loadedAt: d.loadedAt, unloadedAt: d.unloadedAt }, point, settings.radiusKm) : null;

  const prev = d.lastPosition?.at;
  const firstOfDay = !prev || dayOf(prev) !== dayOf(at);
  const actor = opts.actor ?? GPS_ACTOR;
  let record = await store.update<OrderData>(
    order.id,
    { data: { ...(newest ? { lastPosition: { ...point, source: input.source ?? "driver" } } : {}), positions, ...(geoRes ? { geo: geoRes.geo } : {}) } },
    actor,
    firstOfDay ? { action: "note", message: opts.firstOfDayMessage ?? "Prima poziție a zilei primită (GPS)" } : undefined,
  );

  if (!geoRes || !geoRes.transitions.length) return { record, transitions: [], at };
  const stops = d.stops.map((s, i) => (geoRes.doneAt[i] && !s.doneAt ? { ...s, doneAt: geoRes.doneAt[i] } : s));
  const trip = { ...d.trip };
  if (geoRes.arrivedLoadingAt && !trip.arrivedLoadingAt) trip.arrivedLoadingAt = geoRes.arrivedLoadingAt;
  if (geoRes.arrivedUnloadingAt && !trip.arrivedUnloadingAt) trip.arrivedUnloadingAt = geoRes.arrivedUnloadingAt;
  const [first, ...rest] = geoRes.transitions;
  const msg = (t: GeoTransition) => `Status schimbat automat (GPS): ${label(t.from)} → ${label(t.to)}`;
  record = await store.update<OrderData>(
    order.id,
    { status: geoRes.status, data: { stops, trip, ...(geoRes.loadedAt && !d.loadedAt ? { loadedAt: geoRes.loadedAt } : {}), ...(geoRes.unloadedAt && !d.unloadedAt ? { unloadedAt: geoRes.unloadedAt } : {}) } },
    GPS_ACTOR,
    { action: "status", message: msg(first) },
  );
  for (const t of rest) await store.addEvent(order.id, "status", msg(t), GPS_ACTOR);
  return { record, transitions: geoRes.transitions, at };
}

/**
 * Read-only "what would GPS say": replays the stored positions through the geofence rules.
 * Returns the suggested status when it is further along than the current one (used in demo mode and when auto-status is off).
 */
export function suggestStatusFromGps(order: Pick<TmsRecord<OrderData>, "status" | "data">, radiusKm = DEFAULT_RADIUS_KM): string | null {
  const d = order.data;
  const pts = [...(d.positions ?? []), ...(d.lastPosition ? [d.lastPosition] : [])];
  if (!pts.length || isLocked("order", order)) return null;
  const res = replayGeofence({ status: order.status, stops: d.stops, loadedAt: d.loadedAt, unloadedAt: d.unloadedAt }, pts, radiusKm);
  return res.status !== (order.status ?? "pending") ? res.status : null;
}
