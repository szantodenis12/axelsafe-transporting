/**
 * Live ETA refinement — SERVER ONLY. When a truck routing provider is configured (Valhalla / ORS), the remaining route time
 * from the current position through the remaining stops is computed with `computeRoute` (truck profile) and cached on the
 * order (`data.eta`, 15 min). Never blocks a page more than ~3 s: on timeout the formula ETA is used and the late answer
 * is still saved for the next render. Demo / read-only stores are skipped.
 */
import { driveDurationMs, ETA_CACHE_MS, POSITION_FRESH_MS } from "./progress";
import type { OrderData, RouteData } from "./kinds";
import { gpsStops } from "./order-map";
import { computeRoute, hasTruckProvider } from "./routing";
import type { TmsRecord, TmsStore } from "./types";

const WAIT_MS = 3000;
const ETA_ACTOR = { id: null, name: "Sistem (GPS)" };

/** Returns the order with a fresh `eta` when one could be computed in time (else unchanged). */
export async function refreshLiveEta(store: TmsStore, o: TmsRecord<OrderData>, route?: RouteData | null, now = Date.now()): Promise<TmsRecord<OrderData>> {
  if ("demo" in store || !hasTruckProvider()) return o;
  if (o.status !== "in_progress" && o.status !== "loaded") return o;
  const d = o.data;
  const lp = d.lastPosition;
  const posAt = lp ? Date.parse(lp.at) : NaN;
  if (!lp || Number.isNaN(posAt) || now - posAt > POSITION_FRESH_MS) return o;
  const cached = d.eta ? Date.parse(d.eta.at) : NaN;
  if (!Number.isNaN(cached) && now - cached < ETA_CACHE_MS && cached >= posAt - ETA_CACHE_MS) return o;

  const ahead = gpsStops(d.stops).filter((g) => !g.stop.doneAt && (o.status === "in_progress" || g.stop.kind === "unload"));
  if (!ahead.length) return o;
  const points = [{ lat: lp.lat, lon: lp.lon }, ...ahead.map((g) => ({ lat: g.pos[0], lon: g.pos[1] }))];
  const profile = route?.profile ? { weightT: route.profile.weightT, heightM: route.profile.heightM, hazmat: route.profile.hazmat } : {};

  const job = computeRoute(points, profile)
    .then(async (r) => {
      const etaMs = Math.max(Date.now(), posAt + driveDurationMs(r.durationMin / 60));
      const eta = { at: new Date().toISOString(), etaIso: new Date(etaMs).toISOString(), remainingKm: r.distanceKm, source: r.approximate ? "estimare" : r.provider };
      try {
        return await store.update<OrderData>(o.id, { data: { eta } }, ETA_ACTOR);
      } catch {
        return { ...o, data: { ...o.data, eta } } as TmsRecord<OrderData>;
      }
    })
    .catch(() => null);
  const timeout = new Promise<null>((res) => setTimeout(() => res(null), WAIT_MS));
  return (await Promise.race([job, timeout])) ?? o;
}
