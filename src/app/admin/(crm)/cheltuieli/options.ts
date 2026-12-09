import { getNomenclatures } from "@/lib/tms/settings";
import type { DriverData, VehicleData, VendorData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";

/** Picker options for the expense form and list filters. */
export async function expenseOptions(store: TmsStore) {
  const [vendors, vehicles, drivers, nom] = await Promise.all([store.all<VendorData>("vendor"), store.all<VehicleData>("vehicle"), store.all<DriverData>("driver"), getNomenclatures(store)]);
  return {
    vendors: vendors.map((v) => ({ id: v.id, name: v.data.name })).sort((a, b) => a.name.localeCompare(b.name, "ro")),
    vehicles: vehicles.filter((v) => v.data.status !== "sold").map((v) => ({ id: v.id, name: `${v.data.plate} · ${v.data.make}` })).sort((a, b) => a.name.localeCompare(b.name, "ro")),
    drivers: drivers.map((d) => ({ id: d.id, name: d.data.name })).sort((a, b) => a.name.localeCompare(b.name, "ro")),
    categories: nom.expenseCategories,
  };
}
