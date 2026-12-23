/**
 * Routing provider abstraction — SERVER ONLY (reads env vars; never import from a client component).
 * Provider priority:
 *   1. VALHALLA_URL           → self-hosted Valhalla (open source, no key), costing "truck"        → provider "valhalla"
 *   2. ORS_API_KEY or ORS_BASE_URL → OpenRouteService, driving-hgv (truck)                          → provider "ors"
 *        ORS_BASE_URL defaults to https://api.heigit.org/openrouteservice (the old api.openrouteservice.org answers 410 since 12.2026); point it at a self-hosted ORS
 *        and the key becomes optional (Authorization header is sent only when ORS_API_KEY is set).
 *   3. nothing set            → public OSRM demo server (car profile, approximate: true)            → provider "osrm-demo"
 * HERE_API_KEY is reserved for a later provider (not implemented).
 */
import { simplify, round5, type LatLon } from "./geo";

if (typeof window !== "undefined") throw new Error("routing.ts is server-only");

export type RoutingProfile = { weightT?: number; heightM?: number; hazmat?: boolean };
export type RoutePointInput = { lat: number; lon: number };
export type RouteResult = {
  geometry: LatLon[];
  distanceKm: number;
  durationMin: number;
  provider: "valhalla" | "ors" | "osrm-demo";
  approximate: boolean;
  /** No road met the weight / height / ADR limits, so the route was computed without them (show a warning). */
  relaxed?: boolean;
};

/** No drivable route for these points (with the given restrictions). */
export class NoRouteError extends Error {}

export interface RoutingProvider {
  readonly id: RouteResult["provider"];
  route(points: RoutePointInput[], profile: RoutingProfile, signal: AbortSignal): Promise<RouteResult>;
}

const TIMEOUT_MS = 20_000;

const validPoint = (p: RoutePointInput) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;

function coordsToLatLon(coords: unknown): LatLon[] {
  if (!Array.isArray(coords)) return [];
  const out: LatLon[] = [];
  for (const c of coords) {
    if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") out.push([round5(c[1]), round5(c[0])]);
  }
  return out;
}

const ors: RoutingProvider = {
  id: "ors",
  async route(points, profile, signal) {
    const key = process.env.ORS_API_KEY?.trim();
    const base = (process.env.ORS_BASE_URL?.trim() || "https://api.heigit.org/openrouteservice").replace(/\/+$/, "");
    const restrictions: Record<string, number | boolean> = {};
    if (profile.weightT) restrictions.weight = profile.weightT;
    if (profile.heightM) restrictions.height = profile.heightM;
    if (profile.hazmat) restrictions.hazmat = true;
    // radiuses -1 = snap each point to the nearest truck-legal road at any distance (city-centre addresses
    // are often > 350 m, the default, from a road an HGV may use)
    const body: Record<string, unknown> = { coordinates: points.map((p) => [p.lon, p.lat]), radiuses: points.map(() => -1) };
    if (Object.keys(restrictions).length) body.options = { vehicle_type: "hgv", profile_params: { restrictions } };
    const res = await fetch(`${base}/v2/directions/driving-hgv/geojson`, {
      method: "POST",
      headers: { ...(key ? { Authorization: key } : {}), "Content-Type": "application/json", Accept: "application/geo+json" },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      let msg = "";
      try {
        const j = JSON.parse(detail) as { error?: { message?: string } | string };
        msg = typeof j.error === "string" ? j.error : (j.error?.message ?? "");
      } catch {}
      if (res.status === 404 || /could not be found/i.test(msg)) throw new NoRouteError("Nu am găsit un drum pentru camion între aceste puncte. Mută puțin un punct pe un drum principal (zonă industrială, depozit) și recalculează.");
      if (res.status === 429) throw new Error("Limita zilnică a serviciului de rute a fost atinsă. Încearcă din nou mâine sau trece pe serverul propriu (Valhalla).");
      throw new Error(`OpenRouteService a răspuns cu eroare ${res.status}${msg ? `: ${msg}` : ""}.`);
    }
    const j = (await res.json()) as { features?: { geometry?: { coordinates?: unknown }; properties?: { summary?: { distance?: number; duration?: number } } }[] };
    const f = j.features?.[0];
    const geometry = coordsToLatLon(f?.geometry?.coordinates);
    const sum = f?.properties?.summary;
    if (geometry.length < 2 || !sum?.distance) throw new Error("OpenRouteService nu a găsit o rută între puncte.");
    return { geometry: simplify(geometry), distanceKm: Math.round(sum.distance / 100) / 10, durationMin: Math.round((sum.duration ?? 0) / 60), provider: "ors", approximate: false };
  },
};

const osrm: RoutingProvider = {
  id: "osrm-demo",
  async route(points, _profile, signal) {
    const path = points.map((p) => `${p.lon},${p.lat}`).join(";");
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`, { signal, cache: "no-store" });
    if (!res.ok) throw new Error(`Serviciul de rute (OSRM) a răspuns cu eroare ${res.status}.`);
    const j = (await res.json()) as { code?: string; message?: string; routes?: { distance?: number; duration?: number; geometry?: { coordinates?: unknown } }[] };
    const r = j.routes?.[0];
    const geometry = coordsToLatLon(r?.geometry?.coordinates);
    if (j.code !== "Ok" || !r || geometry.length < 2) throw new Error(j.code === "NoRoute" ? "Nu există rută între puncte." : `Serviciul de rute nu a putut calcula traseul${j.message ? `: ${j.message}` : "."}`);
    return { geometry: simplify(geometry), distanceKm: Math.round((r.distance ?? 0) / 100) / 10, durationMin: Math.round((r.duration ?? 0) / 60), provider: "osrm-demo", approximate: true };
  },
};


/** Decodes an encoded polyline (precision 6 for Valhalla). */
function decodePolyline(str: string, precision = 6): LatLon[] {
  const f = 10 ** precision;
  const out: LatLon[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let b: number;
    do {
      b = str.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && i < str.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) {
    lat += next();
    lon += next();
    out.push([round5(lat / f), round5(lon / f)]);
  }
  return out;
}

const valhalla: RoutingProvider = {
  id: "valhalla",
  async route(points, profile, signal) {
    const base = (process.env.VALHALLA_URL?.trim() ?? "").replace(/\/+$/, "");
    const truck: Record<string, number | boolean> = {};
    if (profile.weightT) truck.weight = profile.weightT;
    if (profile.heightM) truck.height = profile.heightM;
    if (profile.hazmat) truck.hazmat = true;
    const res = await fetch(`${base}/route`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locations: points.map((p) => ({ lat: p.lat, lon: p.lon })), costing: "truck", costing_options: { truck }, units: "kilometers", directions_options: { units: "kilometers" } }),
      signal,
      cache: "no-store",
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(`Valhalla a răspuns cu eroare ${res.status}${j?.error ? `: ${j.error}` : ""}.`);
    }
    const j = (await res.json()) as { trip?: { summary?: { length?: number; time?: number }; legs?: { shape?: string }[] } };
    const geometry: LatLon[] = [];
    for (const leg of j.trip?.legs ?? []) {
      const pts = leg.shape ? decodePolyline(leg.shape) : [];
      geometry.push(...(geometry.length ? pts.slice(1) : pts));
    }
    const sum = j.trip?.summary;
    if (geometry.length < 2 || !sum?.length) throw new Error("Valhalla nu a găsit o rută între puncte.");
    return { geometry: simplify(geometry), distanceKm: Math.round(sum.length * 10) / 10, durationMin: Math.round((sum.time ?? 0) / 60), provider: "valhalla", approximate: false };
  },
};

const hasValhalla = () => !!process.env.VALHALLA_URL?.trim();
const hasOrs = () => !!(process.env.ORS_API_KEY?.trim() || process.env.ORS_BASE_URL?.trim());
/** True when a truck-capable provider is configured. */
export const hasTruckProvider = () => hasValhalla() || hasOrs();

/** Picks OpenRouteService when a key exists, otherwise the OSRM demo server. */
export async function computeRoute(points: RoutePointInput[], profile: RoutingProfile = {}): Promise<RouteResult> {
  if (points.length < 2) throw new Error("Adaugă cel puțin două puncte (origine și destinație).");
  if (points.length > 50) throw new Error("Prea multe puncte (maximum 50).");
  if (!points.every(validPoint)) throw new Error("Coordonate invalide.");
  const provider = hasValhalla() ? valhalla : hasOrs() ? ors : osrm;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    try {
      return await provider.route(points, profile, ctl.signal);
    } catch (e) {
      // OSM restriction data is patchy (e.g. maxheight 4.0 on Alpine passes): retry without the limits and flag it
      const restricted = !!(profile.weightT || profile.heightM || profile.hazmat);
      if (!(e instanceof NoRouteError) || !restricted) throw e;
      return { ...(await provider.route(points, {}, ctl.signal)), relaxed: true };
    }
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new Error("Calculul rutei a durat prea mult (20 s). Încearcă din nou.");
    if (e instanceof TypeError) throw new Error("Nu m-am putut conecta la serviciul de rute. Verifică conexiunea la internet.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
