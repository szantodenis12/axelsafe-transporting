/** Vehicle ↔ drivers (several drivers per truck). Isomorphic. */
import type { VehicleData } from "./kinds";

/** Normalised driver ids of a vehicle: `driverIds`, else the legacy single `driverId`. */
export function vehicleDriverIds(d: Pick<VehicleData, "driverIds" | "driverId">): string[] {
  const ids = d.driverIds ?? (d.driverId ? [d.driverId] : []);
  return [...new Set(ids.filter(Boolean))];
}

/** Fields to write on save: `driverIds` + `driverId` (= first, kept for older code paths). */
export function driverFields(ids: string[]): { driverIds: string[] | undefined; driverId: string | undefined } {
  const clean = [...new Set(ids.filter(Boolean))];
  return { driverIds: clean.length ? clean : undefined, driverId: clean[0] };
}
