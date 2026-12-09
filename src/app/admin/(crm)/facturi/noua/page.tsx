import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { INVOICE_DOC_TYPES, today, type Currency, type InvoiceData, type InvoiceDocType } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { InvoiceForm } from "../InvoiceForm";
import { loadFormContext } from "../lib";
import type { InvoiceFormValues } from "../shared";

export const metadata: Metadata = { title: "Adaugă factură" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const many = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export default async function NewInvoicePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store, user } = await tms();
  const requested = many(sp.orderId);
  const copyFrom = many(sp.copyFrom)[0];
  const src = copyFrom ? await store.get<InvoiceData>(copyFrom) : null;
  const ctx = await loadFormContext(store, requested);
  const docTypeParam = many(sp.docType)[0];
  const docType = (docTypeParam && docTypeParam in INVOICE_DOC_TYPES ? docTypeParam : src?.data.docType === "storno" ? "invoice" : (src?.data.docType ?? "invoice")) as InvoiceDocType;

  // prefill from one or more orders (same client + same currency)
  const first = ctx.orders.find((o) => requested.includes(o.id));
  const picked = first ? ctx.orders.filter((o) => requested.includes(o.id) && o.clientId === first.clientId && o.currency === first.currency) : [];
  const issueDate = today();

  let values: InvoiceFormValues;
  if (src && src.kind === "invoice") {
    const d = src.data;
    values = {
      docType,
      partnerId: d.partnerId,
      orderIds: [],
      bankIbans: d.bankIbans,
      issuedBy: user.name,
      buyerRef: d.buyerRef ?? "",
      contractRef: d.contractRef ?? "",
      despatchRef: d.despatchRef ?? "",
      issueDate,
      dueDays: d.dueDays,
      currency: d.currency,
      exchangeRate: "",
      account: d.account ?? "704",
      paymentMethod: d.paymentMethod,
      lines: d.lines.map((l) => ({ ...l, orderId: undefined })),
      discountMode: d.discount?.mode ?? "percent",
      discountValue: d.discount ? String(d.discount.value).replace(".", ",") : "",
      notes: d.notes ?? ctx.invoiceNotes,
    };
  } else {
    const client = ctx.clients.find((c) => c.id === first?.clientId);
    values = {
      docType,
      partnerId: picked.length ? (first?.clientId ?? "") : "",
      orderIds: picked.map((o) => o.id),
      bankIbans: [],
      issuedBy: user.name,
      buyerRef: "",
      contractRef: "",
      despatchRef: "",
      issueDate,
      dueDays: first?.dueDays ?? client?.dueDays ?? 30,
      currency: (first?.currency ?? client?.currency ?? "EUR") as Currency,
      exchangeRate: "",
      account: "704",
      paymentMethod: "transfer",
      lines: picked.flatMap((o) => o.lines),
      discountMode: "percent",
      discountValue: "",
      notes: ctx.invoiceNotes,
    };
  }
  return (
    <>
      <PageHeader
        title={docType === "proforma" ? "Adaugă factură proformă" : "Adaugă factură"}
        subtitle={picked.length ? `Completată din ${picked.length === 1 ? "comanda" : "comenzile"} selectate. Verifică rândurile înainte de emitere.` : "Alege clientul și comenzile nefacturate ca să completezi rândurile automat."}
        crumbs={[{ href: "/admin", label: "Panou control" }, { href: "/admin/facturi", label: "Facturi clienți" }, { label: "Adaugă" }]}
      />
      <InvoiceForm values={values} ctx={ctx} />
    </>
  );
}
