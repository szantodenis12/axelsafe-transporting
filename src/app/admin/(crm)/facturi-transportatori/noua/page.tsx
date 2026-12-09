import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { today } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { CarrierInvoiceForm, type CarrierFormValues } from "../CarrierInvoiceForm";
import { carrierLines, loadCarrierContext } from "../data";

export const metadata: Metadata = { title: "Încarcă factura de la transportator" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function NewCarrierInvoicePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const oid = Array.isArray(sp.orderId) ? sp.orderId[0] : sp.orderId;
  const { store } = await tms();
  const ctx = await loadCarrierContext(store, oid ? [oid] : []);
  const order = oid ? ctx.orders.find((o) => o.id === oid) : undefined;
  const d = order?.data;
  const t = today();
  const values: CarrierFormValues = {
    status: "unpaid",
    docType: "invoice",
    invoiceNumber: "",
    partnerId: d ? ((d.carrierId ?? d.carrier.partnerId) ?? "") : "",
    orderIds: order ? [order.id] : [],
    paymentMethod: "transfer",
    payInEur: false,
    anafIndex: "",
    issueDate: t,
    receivedDate: t,
    dueDays: d?.carrier.paymentTermDays ?? 30,
    currency: d?.carrier.currency ?? "EUR",
    exchangeRate: "",
    lines: d && order ? carrierLines(d, order.number ?? "") : [{ description: "", unit: "transport", quantity: 1, price: 0, vatRate: 0 }],
    notes: "",
  };
  return (
    <>
      <PageHeader
        title="Încarcă factura de la transportator"
        subtitle={order ? `Completată din comanda ${order.number}. Verifică numărul și datele de pe factura primită.` : "Înregistrează factura primită de la transportator, ca să o poți urmări la plată."}
        crumbs={[{ href: "/admin/facturi-transportatori", label: "Facturi transportatori" }, { label: "Adaugă" }]}
      />
      <CarrierInvoiceForm values={values} carriers={ctx.carrierOpts} orders={ctx.orderOpts} />
    </>
  );
}
