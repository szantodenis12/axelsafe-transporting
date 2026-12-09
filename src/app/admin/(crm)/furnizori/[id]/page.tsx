import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { DataTable, EventLog, PageHeader, Panel, StatusBadge, Tabs, type Column } from "@/components/admin/kit";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import type { VendorData, VendorInvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { BlockPanel, BlockedBadge, PartnerActions, PartnerInfo } from "../../parteneri/_shared/PartnerView";

export const metadata: Metadata = { title: "Furnizor" };

const TABS = ["info", "facturi", "istoric"] as const;
type Tab = (typeof TABS)[number];
const FIELD_LABELS: Record<string, string> = { name: "Denumire", vatNumber: "CUI", address: "Adresă", contacts: "Contacte", banks: "Conturi bancare", blocked: "Blocat", paymentTermDays: "Termen de plată" };

export default async function VendorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "info";
  const { store } = await tms();
  const rec = await store.get<VendorData>(id);
  if (!rec || rec.kind !== "vendor") notFound();
  const d = rec.data;
  const [invoices, events] = await Promise.all([store.all<VendorInvoiceData>("vendor_invoice", { partnerId: id }), tab === "istoric" ? store.events(id) : Promise.resolve([])]);
  invoices.sort((a, b) => (b.data.issueDate ?? "").localeCompare(a.data.issueDate ?? ""));
  const open = invoices.filter((i) => i.status !== "paid" && i.data.totals.total - i.data.paid > 0.004);
  const toPay = sumByCurrency(open.map((i) => ({ amount: i.data.totals.total - i.data.paid, currency: i.data.currency })));
  const href = (t: Tab) => `/admin/furnizori/${id}${t === "info" ? "" : `?tab=${t}`}`;

  const cols: Column<TmsRecord<VendorInvoiceData>>[] = [
    { key: "nr", label: "Factură", render: (i) => <Link className="row-link" href={`/admin/facturi-furnizori/${i.id}`}>{i.data.invoiceNumber || i.number || "—"}</Link> },
    { key: "cat", label: "Categorie", hideBelow: "md", render: (i) => i.data.category },
    { key: "date", label: "Emisă", render: (i) => fmtDate(i.data.issueDate) },
    { key: "due", label: "Scadentă", render: (i) => fmtDate(i.data.dueDate) },
    { key: "status", label: "Status", render: (i) => <StatusBadge kind="vendor_invoice" status={i.status} /> },
    { key: "total", label: "Total", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(i.data.totals.total, i.data.currency)}</span> },
    { key: "rest", label: "Rest de plată", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(Math.max(0, i.data.totals.total - i.data.paid), i.data.currency)}</span> },
  ];

  return (
    <>
      <PageHeader
        title={d.name}
        subtitle={[d.vatNumber, d.address.city].filter(Boolean).join(" · ") || undefined}
        badge={<BlockedBadge d={d} />}
        crumbs={[{ href: "/admin/furnizori", label: "Furnizori" }, { label: d.name }]}
        actions={
          <>
            <Link href={`/admin/furnizori/${id}/editare`} className="a-btn">
              <Pencil size={15} /> Editare
            </Link>
            <PartnerActions id={id} blocked={d.blocked} />
          </>
        }
      />
      <Tabs
        active={tab}
        tabs={[
          { key: "info", label: "Informații", href: href("info") },
          { key: "facturi", label: "Facturi", href: href("facturi"), count: invoices.length },
          { key: "istoric", label: "Istoric", href: href("istoric") },
        ]}
      />
      {tab === "info" ? (
        <div className="space-y-6">
          <PartnerInfo d={d} />
          <BlockPanel id={id} blocked={d.blocked} />
        </div>
      ) : null}
      {tab === "facturi" ? (
        <Panel title="Facturi primite" subtitle={open.length ? `De plătit: ${fmtByCurrency(toPay)}` : undefined} flush>
          <DataTable columns={cols} rows={invoices} rowKey={(i) => i.id} empty={<p className="text-[0.875rem] text-ink-3">Nicio factură de la acest furnizor.</p>} />
        </Panel>
      ) : null}
      {tab === "istoric" ? (
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      ) : null}
    </>
  );
}
