import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { today } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { VendorInvoiceForm } from "../VendorInvoiceForm";
import { loadVendorContext } from "../data";

export const metadata: Metadata = { title: "Adaugă factură furnizor" };

export default async function NewVendorInvoicePage() {
  const { store } = await tms();
  const ctx = await loadVendorContext(store);
  return (
    <>
      <PageHeader title="Adaugă factură furnizor" subtitle="Facturi de cheltuieli (combustibil, service, abonamente…), nu cele de transport." crumbs={[{ href: "/admin/facturi-furnizori", label: "Facturi furnizori" }, { label: "Adaugă" }]} />
      <VendorInvoiceForm
        values={{ invoiceNumber: "", partnerId: "", description: "", category: ctx.categories[0] ?? "Altele", expenseType: "indirect", vehicleId: "", issueDate: today(), dueDays: 30, currency: "RON", exchangeRate: "", lines: [{ description: "", quantity: 1, price: 0, vatRate: 21 }] }}
        vendors={ctx.vendors}
        categories={ctx.categories}
        vehicles={ctx.vehicles}
      />
    </>
  );
}
