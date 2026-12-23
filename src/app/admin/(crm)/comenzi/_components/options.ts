/** Server-side loader for the pickers used by order / quote forms. */
import { TRANSPORT_TYPES, type CarrierData, type ClientData, type CustomsData, type LocationData, type RouteData, type SeriesDoc, type VehicleData } from "@/lib/tms/kinds";
import { getNomenclatures, peekDocNumber, seriesFor } from "@/lib/tms/settings";
import type { TmsStore } from "@/lib/tms/types";
import { toPartnerOption, type FormOptions } from "./shared";

export async function loadFormOptions(store: TmsStore, doc: SeriesDoc): Promise<FormOptions> {
  const [clients, carriers, vehicles, locations, customs, routes, series, nom] = await Promise.all([
    store.all<ClientData>("client"),
    store.all<CarrierData>("carrier"),
    store.all<VehicleData>("vehicle"),
    store.all<LocationData>("location"),
    store.all<CustomsData>("customs"),
    store.all<RouteData>("route"),
    seriesFor(store, doc),
    getNomenclatures(store),
  ]);
  const byName = <T extends { name?: string }>(a: { data: T }, b: { data: T }) => (a.data.name ?? "").localeCompare(b.data.name ?? "", "ro");
  return {
    clients: clients.sort(byName).map(toPartnerOption),
    carriers: carriers.sort(byName).map(toPartnerOption),
    vehicles: vehicles
      .filter((v) => v.data.status !== "sold")
      .map((v) => ({ id: v.id, plate: v.data.plate, type: v.data.type, ownerId: v.data.ownerId })),
    locations: locations
      .map((l) => ({ id: l.id, label: l.title ?? `${l.data.address}, ${l.data.city}`, data: l.data }))
      .sort((a, b) => a.label.localeCompare(b.label, "ro")),
    customs: customs.map((c) => ({ id: c.id, label: c.data.name + (c.data.city ? ` — ${c.data.city}` : "") })),
    routes: routes.map((r) => ({ id: r.id, label: r.data.name, distanceKm: r.data.distanceKm })).sort((a, b) => a.label.localeCompare(b.label, "ro")),
    series: await Promise.all(
      series.map(async (s) => ({
        name: s.name,
        label: s.transportType && s.transportType in TRANSPORT_TYPES ? `${s.name} — ${TRANSPORT_TYPES[s.transportType as keyof typeof TRANSPORT_TYPES]}` : s.name,
        transportType: s.transportType,
        number: await peekDocNumber(store, doc, s.name),
      })),
    ),
    cargoTypes: nom.cargoTypes,
    packaging: nom.packaging,
  };
}
