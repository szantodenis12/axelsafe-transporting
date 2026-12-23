import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Notice, PageHeader } from "@/components/admin/kit";
import type { InvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { InvoiceForm } from "../../InvoiceForm";
import { loadFormContext } from "../../lib";
import type { InvoiceFormValues } from "../../shared";

export const metadata: Metadata = { title: "Editare factură" };

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await tms();
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") notFound();
  if (!canModify(user, "invoice", rec)) redirect(`/admin/facturi/${id}`);
  const d = rec.data;
  const locked = d.paid > 0 || rec.status === "cancelled" || d.efactura === "sent" || d.efactura === "confirmed";
  const ctx = await loadFormContext(store, d.orderIds);
  const values: InvoiceFormValues = {
    id,
    docType: d.docType,
    series: d.series,
    number: rec.number,
    partnerId: d.partnerId,
    orderIds: d.orderIds,
    bankIbans: d.bankIbans,
    issuedBy: d.issuedBy ?? "",
    buyerRef: d.buyerRef ?? "",
    contractRef: d.contractRef ?? "",
    despatchRef: d.despatchRef ?? "",
    issueDate: d.issueDate,
    dueDays: d.dueDays,
    currency: d.currency,
    exchangeRate: d.exchangeRate ? String(d.exchangeRate).replace(".", ",") : "",
    account: d.account ?? "",
    paymentMethod: d.paymentMethod,
    lines: d.lines,
    discountMode: d.discount?.mode ?? "percent",
    discountValue: d.discount ? String(d.discount.value).replace(".", ",") : "",
    notes: d.notes ?? "",
  };
  return (
    <>
      <PageHeader title={`Editare ${rec.number}`} crumbs={[{ href: "/admin/facturi", label: "Facturi clienți" }, { href: `/admin/facturi/${id}`, label: rec.number ?? "Factură" }, { label: "Editare" }]} />
      <LockNotice kind="invoice" rec={rec} isOwner={user.isOwner} />
      {locked ? (
        <Notice tone="amber" title="Factura nu mai poate fi editată">
          Are încasări, este anulată sau a fost trimisă în e-Factura. Folosește „Stornează” pentru corecturi.
        </Notice>
      ) : (
        <InvoiceForm values={values} ctx={ctx} />
      )}
    </>
  );
}
