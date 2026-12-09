import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { CarrierData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { CarrierForm } from "../../CarrierForm";

export const metadata: Metadata = { title: "Editează transportator" };

export default async function EditCarrierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<CarrierData>(id);
  if (!rec || rec.kind !== "carrier") notFound();
  return (
    <>
      <PageHeader title="Editează transportator" subtitle={rec.data.name} crumbs={[{ href: "/admin/transportatori", label: "Transportatori" }, { href: `/admin/transportatori/${id}`, label: rec.data.name }, { label: "Editare" }]} />
      <CarrierForm id={id} data={rec.data} />
    </>
  );
}
