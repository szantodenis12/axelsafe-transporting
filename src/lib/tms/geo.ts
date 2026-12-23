/** Geometry helpers for routes and the live map. Isomorphic, no dependencies. */
import type { RoutePoint } from "./kinds";

export type LatLon = [number, number];

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pathLengthKm(path: LatLon[]): number {
  let t = 0;
  for (let i = 1; i < path.length; i++) t += haversineKm(path[i - 1], path[i]);
  return t;
}

/** Point at fraction `f` (0..1) of the path length. */
export function pointAlong(path: LatLon[], f: number): LatLon | null {
  if (!path.length) return null;
  if (path.length === 1) return path[0];
  const total = pathLengthKm(path);
  if (total === 0) return path[0];
  const target = Math.min(1, Math.max(0, f)) * total;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const seg = haversineKm(path[i - 1], path[i]);
    if (acc + seg >= target) {
      const t = seg === 0 ? 0 : (target - acc) / seg;
      return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t];
    }
    acc += seg;
  }
  return path[path.length - 1];
}

/** Keeps at most `max` points (evenly spaced, first and last always kept). */
export function simplify(path: LatLon[], max = 1500): LatLon[] {
  if (path.length <= max) return path;
  const out: LatLon[] = [];
  const step = (path.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(path[Math.round(i * step)]);
  return out;
}

export const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

/** Google Maps directions URL (max 9 intermediate points are honoured by Google). */
export function googleDirectionsUrl(points: Pick<RoutePoint, "lat" | "lon">[]): string | null {
  if (points.length < 2) return null;
  const f = (p: Pick<RoutePoint, "lat" | "lon">) => `${round5(p.lat)},${round5(p.lon)}`;
  const mid = points.slice(1, -1).map(f).join("|");
  const q = [`api=1`, `origin=${f(points[0])}`, `destination=${f(points[points.length - 1])}`, mid ? `waypoints=${encodeURIComponent(mid)}` : "", "travelmode=driving"].filter(Boolean);
  return `https://www.google.com/maps/dir/?${q.join("&")}`;
}

export const MAX_GOOGLE_WAYPOINTS = 9;

/** Distance in km from point `p` to the segment a–b (equirectangular approximation, fine below ~1000 km). */
export function distToSegmentKm(p: LatLon, a: LatLon, b: LatLon): number {
  const k = Math.cos(rad(p[0]));
  const x = (q: LatLon) => rad(q[1] - p[1]) * k * R;
  const y = (q: LatLon) => rad(q[0] - p[0]) * R;
  const ax = x(a), ay = y(a), bx = x(b), by = y(b);
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, (-ax * dx - ay * dy) / len2));
  return Math.hypot(ax + t * dx, ay + t * dy);
}

/** Distance in km from `p` to the closest point of a polyline (Infinity for fewer than 2 points). */
export function distToPolylineKm(p: LatLon, path: LatLon[]): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) best = Math.min(best, distToSegmentKm(p, path[i - 1], path[i]));
  return best;
}
