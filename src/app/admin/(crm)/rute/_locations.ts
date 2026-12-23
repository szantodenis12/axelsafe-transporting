import { parseGps } from "@/lib/tms/maps";
import type { LocationData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";
import type { LocationPick } from "./RouteEditor";

/** Saved locations that have valid GPS coordinates (for the route point picker). */
export async function loadLocationPicks(store: TmsStore): Promise<LocationPick[]> {
  const locs = await store.all<LocationData>("location");
  const out: LocationPick[] = [];
  for (const l of locs) {
    const p = parseGps(l.data.gps);
    if (p) out.push({ id: l.id, label: l.title ?? `${l.data.address}, ${l.data.city}`, lat: p[0], lon: p[1] });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "ro"));
}
