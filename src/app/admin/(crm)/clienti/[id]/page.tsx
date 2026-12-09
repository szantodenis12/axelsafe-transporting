import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Plus } from "lucide-react";
import { Badge, DataTable, EventLog, Kpi, PageHeader, Panel, StatusBadge, Tabs, type Column } from "@/components/admin/kit";
import { daysUntil, fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { INVOICE_DOC_TYPES, type ClientData, type InvoiceData, type OrderData, type PartyTerms } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { BlockPanel, BlockedBadge, PartnerActions, PartnerFiles, PartnerInfo } from "../../parteneri/_shared/PartnerView";
import { FileText, Receipt, Scale, AlertTriangle } from "lucide-react";

export const metadata: Metadata = { title: "Client" };

const TABS = ["info", "comenzi", "facturi", "documente", "istoric"] as const;
type Tab = (typeof TABS)[number];
const CLIENT_DOC_TYPES = ["Contract", "Carte de identitate", "Altul"] as const;

const FIELD_LABELS: Record<string, string> = { name: "Denumire", vatNumber: "CUI", address: "Adresă", contacts: "Contacte", banks: "Conturi bancare", blocked: "Blocat", paymentTermDays: "Termen de plată", rating: "Rating" };

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "info";
  const { store } = await tms();
  const rec = await store.get<ClientData>(id);
  if (!rec || rec.kind !== "client") notFound();
  const d = rec.data;

  const [orders, invoices, events] = await Promise.all([
    store.all<OrderData>("order", { clientId: id }),
    store.all<InvoiceData>("invoice", { partnerId: id }),
    tab === "istoric" ? store.events(id) : Promise.resolve([]),
  ]);
  const href = (t: Tab) => `/admin/clienti/${id}${t === "info" ? "" : `?tab=${t}`}`;
  orders.sort((a, b) => (b.data.date ?? "").localeCompare(a.data.date ?? ""));
  invoices.sort((a, b) => (b.data.issueDate ?? "").localeCompare(a.data.issueDate ?? ""));

  const live = invoices.filter((i) => i.status !== "cancelled" && i.data.docType !== "proforma");
  const open = live.filter((i) => i.status !== "paid" && i.data.totals.total - i.data.paid > 0.004);
  const balance = sumByCurrency(open.map((i) => ({ amount: i.data.totals.total - i.data.paid, currency: i.data.currency })));
  const overdue = open.filter((i) => (daysUntil(i.data.dueDate) ?? 0) < 0);
  const ordersTotal = sumByCurrency(orders.filter((o) => o.status !== "cancelled").map((o) => ({ amount: o.data.client?.price ?? 0, currency: o.data.client?.currency ?? "EUR" })));

  const orderCols: Column<TmsRecord<OrderData>>[] = [
    { key: "nr", label: "Comandă", render: (o) => <Link className="row-link" href={`/admin/comenzi/${o.id}`}>{o.number ?? "—"}</Link> },
    { key: "date", label: "Data", render: (o) => fmtDate(o.data.date) },
    { key: "route", label: "Traseu", hideBelow: "md", render: (o) => <span className="muted">{o.data.route?.from || o.data.route?.to ? `${o.data.route?.from ?? "?"} → ${o.data.route?.to ?? "?"}` : "—"}</span> },
    { key: "status", label: "Status", render: (o) => <StatusBadge kind="order" status={o.status} /> },
    { key: "price", label: "Preț", num: true, render: (o) => <span className="tabular whitespace-nowrap">{fmtMoney((o.data.client as PartyTerms | undefined)?.price, o.data.client?.currency)}</span> },
  ];
  const invCols: Column<TmsRecord<InvoiceData>>[] = [
    { key: "nr", label: "Factură", render: (i) => <Link className="row-link" href={`/admin/facturi/${i.id}`}>{i.number ?? "—"}</Link> },
    { key: "type", label: "Tip", hideBelow: "md", render: (i) => INVOICE_DOC_TYPES[i.data.docType] ?? i.data.docType },
    { key: "date", label: "Emisă", render: (i) => fmtDate(i.data.issueDate) },
    { key: "due", label: "Scadentă", render: (i) => <span className={open.includes(i) && (daysUntil(i.data.dueDate) ?? 0) < 0 ? "text-[var(--tone-red-fg)]" : ""}>{fmtDate(i.data.dueDate)}</span> },
    { key: "status", label: "Status", render: (i) => <StatusBadge kind="invoice" status={i.status} /> },
    { key: "total", label: "Total", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(i.data.totals.total, i.data.currency)}</span> },
    { key: "rest", label: "Rest de plată", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(Math.max(0, i.data.totals.total - i.data.paid), i.data.currency)}</span> },
  ];

  return (
    <>
      <PageHeader
        title={d.name}
        subtitle={[d.vatNumber, d.address.city].filter(Boolean).join(" · ") || undefined}
        badge={
          <span className="inline-flex flex-wrap gap-2">
            {d.prospect ? <Badge tone="violet">Prospect</Badge> : null}
            <BlockedBadge d={d} />
          </span>
        }
        crumbs={[{ href: "/admin/clienti", label: "Clienți" }, { label: d.name }]}
        actions={
          <>
            <Link href={`/admin/comenzi/noua?clientId=${id}`} className="a-btn a-btn-primary">
              <Plus size={15} /> Comandă nouă
            </Link>
            <Link href={`/admin/clienti/${id}/editare`} className="a-btn">
              <Pencil size={15} /> Editare
            </Link>
            <PartnerActions id={id} blocked={d.blocked} />
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi icon={FileText} label="Comenzi" value={orders.length} hint={fmtByCurrency(ordersTotal)} tone="blue" />
        <Kpi icon={Scale} label="Sold de încasat" value={fmtByCurrency(balance)} hint={`${open.length} facturi neîncasate`} tone={open.length ? "amber" : "green"} />
        <Kpi icon={overdue.length ? AlertTriangle : Receipt} label="Facturi scadente" value={overdue.length} hint={overdue.length ? "Depășit termenul de plată" : "Nicio întârziere"} tone={overdue.length ? "red" : "green"} />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "info", label: "Informații", href: href("info") },
          { key: "comenzi", label: "Comenzi", href: href("comenzi"), count: orders.length },
          { key: "facturi", label: "Facturi", href: href("facturi"), count: invoices.length },
          { key: "documente", label: "Documente", href: href("documente"), count: d.files?.length },
          { key: "istoric", label: "Istoric", href: href("istoric") },
        ]}
      />
      {tab === "info" ? (
        <div className="space-y-6">
          <PartnerInfo
            d={d}
            extra={[
              { label: "Client asigurat", value: d.insured ? `Da${d.insuredAmount != null ? ` · ${fmtMoney(d.insuredAmount, d.currency)}` : ""}` : "Nu" },
              { label: "Observații asigurare", value: d.insuranceNotes },
              { label: "Penalități", value: d.penaltyPerDay != null ? `${d.penaltyPerDay}% / zi` : undefined },
              { label: "Conținut factură", value: d.invoiceContent === "invoice_cmr" ? "Factura + CMR" : d.invoiceContent === "invoice_cmr_confirmation" ? "Factura + CMR + confirmare" : "Doar factura" },
              { label: "Serie facturare automată", value: d.autoInvoiceSeries },
              { label: "Notificări", value: [d.notifyOrderStatus ? "status comandă" : "", d.notifyInvoice ? "factură pe e-mail" : ""].filter(Boolean).join(", ") || "Dezactivate" },
              { label: "Cifră de afaceri", value: d.turnover != null ? fmtMoney(d.turnover) : undefined },
              { label: "Cod CAEN", value: d.caen },
              { label: "Angajați", value: d.employees },
            ]}
          />
          <BlockPanel id={id} blocked={d.blocked} />
        </div>
      ) : null}
      {tab === "comenzi" ? (
        <Panel title="Comenzi" subtitle={orders.length ? `Total: ${fmtByCurrency(ordersTotal)} (fără TVA, fără comenzi anulate)` : undefined} flush>
          <DataTable columns={orderCols} rows={orders} rowKey={(o) => o.id} empty={<p className="text-[0.875rem] text-ink-3">Nicio comandă pentru acest client. <Link className="underline" href={`/admin/comenzi/noua?clientId=${id}`}>Creează prima comandă</Link>.</p>} />
        </Panel>
      ) : null}
      {tab === "facturi" ? (
        <Panel title="Facturi" subtitle={open.length ? `Sold de încasat: ${fmtByCurrency(balance)} · ${overdue.length} scadente` : "Toate facturile sunt încasate."} flush>
          <DataTable columns={invCols} rows={invoices} rowKey={(i) => i.id} empty={<p className="text-[0.875rem] text-ink-3">Nicio factură emisă acestui client.</p>} />
        </Panel>
      ) : null}
      {tab === "documente" ? <PartnerFiles id={id} files={d.files} docTypes={CLIENT_DOC_TYPES} /> : null}
      {tab === "istoric" ? (
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      ) : null}
    </>
  );
}
