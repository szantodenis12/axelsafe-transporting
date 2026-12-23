import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { VendorInvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { VendorInvoiceForm } from "../../VendorInvoiceForm";
import { loadVendorContext } from "../../data";

export const metadata: Metadata = { title: "Editare factură furnizor" };

export default async function EditVendorInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await tms();
  const rec = await store.get<VendorInvoiceData>(id);
  if (!rec || rec.kind !== "vendor_invoice") notFound();
  if (!canModify(user, "vendor_invoice", rec)) redirect(`/admin/facturi-furnizori/${id}`);
  const d = rec.data;
  const ctx = await loadVendorContext(store);
  const days = Math.max(0, Math.round((Date.parse(`${d.dueDate}T12:00:00Z`) - Date.parse(`${d.issueDate}T12:00:00Z`)) / 86_400_000));
  return (
    <>
      <PageHeader title={`Editare ${d.invoiceNumber}`} crumbs={[{ href: "/admin/facturi-furnizori", label: "Facturi furnizori" }, { href: `/admin/facturi-furnizori/${id}`, label: d.invoiceNumber }, { label: "Editare" }]} />
      <LockNotice kind="vendor_invoice" rec={rec} isOwner={user.isOwner} />
      <VendorInvoiceForm
        values={{ id, invoiceNumber: d.invoiceNumber, partnerId: d.partnerId, description: d.description ?? "", category: d.category, expenseType: d.expenseType, vehicleId: d.vehicleId ?? "", liters: d.liters != null ? String(d.liters).replace(".", ",") : "", odometerKm: d.odometerKm != null ? String(d.odometerKm) : "", issueDate: d.issueDate, dueDays: days, currency: d.currency, exchangeRate: d.exchangeRate ? String(d.exchangeRate).replace(".", ",") : "", lines: d.lines }}
        vendors={ctx.vendors}
        categories={ctx.categories}
        vehicles={ctx.vehicles}
      />
    </>
  );
}
