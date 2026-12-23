/** Google Maps links for saved locations / stops. Isomorphic. */
import { COUNTRIES, type LocationData } from "./kinds";

/** "46.7712, 24.6996" / "46.7712 24.6996" / "46,7712; 24,6996" → [lat, lon] when valid. */
export function parseGps(gps?: string | null): [number, number] | null {
  if (!gps) return null;
  const nums = gps.match(/-?\d+(?:[.,]\d+)?/g);
  if (!nums || nums.length < 2) return null;
  const lat = Number(nums[0].replace(",", "."));
  const lon = Number(nums[1].replace(",", "."));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return [lat, lon];
}

/** Opens the exact GPS point when known, otherwise searches the full address. */
export function mapsUrl(l: Pick<LocationData, "company" | "address" | "city" | "postalCode" | "country" | "gps">): string {
  const point = parseGps(l.gps);
  const query = point
    ? `${point[0]},${point[1]}`
    : [l.company, l.address, [l.postalCode, l.city].filter(Boolean).join(" "), COUNTRIES[l.country] ?? l.country].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
