import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import type { CarrierData, DriverData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { VehicleForm, ownerOptions } from "../VehicleForm";

export const metadata: Metadata = { title: "Adaugă vehicul" };

export default async function NewVehiclePage() {
  const { store } = await tms();
  const [carriers, drivers] = await Promise.all([store.all<CarrierData>("carrier"), store.all<DriverData>("driver")]);
  return (
    <>
      <PageHeader title="Adaugă vehicul" crumbs={[{ href: "/admin/flota", label: "Flotă" }, { label: "Adaugă" }]} />
      <VehicleForm owners={ownerOptions(carriers)} drivers={drivers.filter((d) => d.data.type === "Șofer" && d.data.active !== false).map((d) => ({ id: d.id, name: d.data.name }))} />
    </>
  );
}
