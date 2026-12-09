import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { CarrierInvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { CarrierInvoiceForm } from "../../CarrierInvoiceForm";
import { fromRecord, loadCarrierContext } from "../../data";

export const metadata: Metadata = { title: "Editare factură transportator" };

export default async function EditCarrierInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<CarrierInvoiceData>(id);
  if (!rec || rec.kind !== "carrier_invoice") notFound();
  const ctx = await loadCarrierContext(store, rec.data.orderIds);
  return (
    <>
      <PageHeader title={`Editare ${rec.data.invoiceNumber}`} crumbs={[{ href: "/admin/facturi-transportatori", label: "Facturi transportatori" }, { href: `/admin/facturi-transportatori/${id}`, label: rec.data.invoiceNumber }, { label: "Editare" }]} />
      <CarrierInvoiceForm values={fromRecord(id, rec.status, rec.data)} carriers={ctx.carrierOpts} orders={ctx.orderOpts} />
    </>
  );
}
