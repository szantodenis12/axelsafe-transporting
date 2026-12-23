/** Licence-plate helpers — isomorphic. "CJ 85 SJZ", "cj-85-sjz" and "cj85sjz" all normalise to "CJ85SJZ". */
import type { OrderData } from "./kinds";

export const normPlate = (v: string | undefined | null): string => (v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

/** All normalised plates of an order: truck + trailer typed on the order (free text for carriers), the linked fleet vehicle, UIT plates. */
export function orderPlates(o: OrderData, vehiclePlateById?: Map<string, string>): string[] {
  const raw = [o.vehicle?.plate, o.vehicle?.trailerPlate, o.vehicle?.vehicleId ? vehiclePlateById?.get(o.vehicle.vehicleId) : undefined, ...(o.uit ?? []).flatMap((u) => [u.plate, u.trailer])];
  return [...new Set(raw.map(normPlate).filter(Boolean))];
}

/** True when any plate contains the (normalised) query. An empty query matches everything. */
export const plateMatches = (plates: string[], query: string): boolean => {
  const n = normPlate(query);
  return !n || plates.some((p) => p.includes(n));
};
