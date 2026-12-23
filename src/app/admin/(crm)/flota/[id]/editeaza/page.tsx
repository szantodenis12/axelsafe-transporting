import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { CarrierData, DriverData, VehicleData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import { VehicleForm, ownerOptions } from "../../VehicleForm";

export const metadata: Metadata = { title: "Modifică vehicul" };

export default async function EditVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<VehicleData>(id);
  if (!rec || rec.kind !== "vehicle") notFound();
  const [carriers, drivers] = await Promise.all([store.all<CarrierData>("carrier"), store.all<DriverData>("driver")]);
  return (
    <>
      <PageHeader title={`Modifică ${rec.data.plate}`} crumbs={[{ href: "/admin/flota", label: "Flotă" }, { href: `/admin/flota/${id}`, label: rec.data.plate }, { label: "Modifică" }]} />
      <VehicleForm id={id} data={rec.data} owners={ownerOptions(carriers)} drivers={drivers.filter((d) => (d.data.type === "Șofer" && d.data.active !== false) || vehicleDriverIds(rec.data).includes(d.id)).map((d) => ({ id: d.id, name: d.data.name }))} />
    </>
  );
}
