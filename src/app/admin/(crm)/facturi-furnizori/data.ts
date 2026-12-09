import { getNomenclatures } from "@/lib/tms/settings";
import type { VendorData, VehicleData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";

export async function loadVendorContext(store: TmsStore) {
  const [vendors, vehicles, nom] = await Promise.all([store.all<VendorData>("vendor"), store.all<VehicleData>("vehicle"), getNomenclatures(store)]);
  return {
    vendors: vendors.map((v) => ({ id: v.id, name: v.data.name })).sort((a, b) => a.name.localeCompare(b.name, "ro")),
    vehicles: vehicles.map((v) => [v.id, `${v.data.plate} · ${v.data.make}`] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro")),
    categories: nom.expenseCategories,
  };
}
