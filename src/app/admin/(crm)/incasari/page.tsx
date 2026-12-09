import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, Kpi, PageHeader, Pagination, Panel, Tabs, qs, type Column } from "@/components/admin/kit";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { PAYMENT_METHODS, type PaymentData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "Încasări și plăți" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const TABS = {
  clienti: { label: "Încasări clienți", kind: "invoice", href: "/admin/facturi", doc: "Factură client", partner: "Client" },
  transportatori: { label: "Plăți transportatori", kind: "carrier_invoice", href: "/admin/facturi-transportatori", doc: "Factură transportator", partner: "Transportator" },
  furnizori: { label: "Plăți furnizori", kind: "vendor_invoice", href: "/admin/facturi-furnizori", doc: "Factură furnizor", partner: "Furnizor" },
} as const;
type TabKey = keyof typeof TABS;

export default async function PaymentsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const tab: TabKey = one(sp.tab) in TABS ? (one(sp.tab) as TabKey) : "clienti";
  const cfg = TABS[tab];
  const q = one(sp.q).slice(0, 80);
  const partner = one(sp.partner);
  const method = one(sp.method);
  const from = one(sp.from);
  const to = one(sp.to);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const everything = await store.all<PaymentData>("payment");

  const counts: Record<TabKey, number> = { clienti: 0, transportatori: 0, furnizori: 0 };
  for (const p of everything) for (const k of Object.keys(TABS) as TabKey[]) if (p.data.invoiceKind === TABS[k].kind) counts[k]++;

  const inTab = everything.filter((p) => p.data.invoiceKind === cfg.kind);
  const needle = norm(q);
  const rows = inTab
    .filter((p) => (!partner || p.data.partnerId === partner) && (!method || p.data.method === method) && (!from || p.data.date >= from) && (!to || p.data.date <= to))
    .filter((p) => !needle || norm(`${p.data.partnerName ?? ""} ${p.number ?? ""} ${p.title ?? ""} ${p.data.note ?? ""}`).includes(needle))
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || b.createdAt.localeCompare(a.createdAt));
  const totals = sumByCurrency(rows.map((p) => ({ amount: p.data.amount, currency: p.data.currency })));
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const invoices = pageRows.length ? await store.getMany(pageRows.map((p) => p.data.invoiceId)) : [];
  const numberOf = new Map(invoices.map((i) => [i.id, i.number ?? i.title ?? i.id.slice(0, 8)]));
  const partnerOpts = [...new Map(inTab.filter((p) => p.data.partnerId).map((p) => [p.data.partnerId as string, p.data.partnerName ?? "—"])).entries()].sort((a, b) => a[1].localeCompare(b[1], "ro"));

  const columns: Column<TmsRecord<PaymentData>>[] = [
    { key: "date", label: "Dată", render: (p) => <span className="tabular whitespace-nowrap">{fmtDate(p.data.date)}</span> },
    { key: "partner", label: cfg.partner, render: (p) => p.data.partnerName ?? "—" },
    { key: "doc", label: cfg.doc, render: (p) => <Link href={`${cfg.href}/${p.data.invoiceId}`} className="row-link tabular">{numberOf.get(p.data.invoiceId) ?? "—"}</Link> },
    { key: "amount", label: "Sumă", num: true, render: (p) => <span className="tabular whitespace-nowrap">{fmtMoney(p.data.amount)}</span> },
    { key: "cur", label: "Monedă", hideBelow: "sm", render: (p) => p.data.currency },
    { key: "method", label: "Modalitate", hideBelow: "md", render: (p) => PAYMENT_METHODS[p.data.method] },
    ...(tab === "clienti" ? [{ key: "rec", label: "Chitanță", hideBelow: "md" as const, render: (p: TmsRecord<PaymentData>) => <span className="tabular">{p.data.receiptNumber ?? "—"}</span> }] : []),
    { key: "note", label: "Note", hideBelow: "lg", render: (p) => <span className="muted">{p.data.note ?? "—"}</span> },
  ];

  const base = "/admin/incasari";
  return (
    <>
      <PageHeader title="Încasări și plăți" subtitle="Toate sumele încasate de la clienți și plătite transportatorilor și furnizorilor. Totalurile sunt separate pe monede." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "Încasări și plăți" }]} />
      <Tabs active={tab} tabs={(Object.keys(TABS) as TabKey[]).map((k) => ({ key: k, label: TABS[k].label, count: counts[k], href: `${base}?tab=${k}` }))} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Kpi icon={tab === "clienti" ? ArrowDownLeft : ArrowUpRight} tone={tab === "clienti" ? "green" : "amber"} label={tab === "clienti" ? "Total încasat" : "Total plătit"} value={<span className="text-[1.25rem]">{fmtByCurrency(totals)}</span>} hint={`${rows.length} ${rows.length === 1 ? "înregistrare" : "înregistrări"} în filtrul curent`} />
        <Kpi icon={Wallet} tone="grey" label="Perioadă" value={<span className="text-[1.25rem]">{from || to ? `${from ? fmtDate(from) : "început"} – ${to ? fmtDate(to) : "azi"}` : "Toate"}</span>} hint="Folosește filtrele pentru o lună sau un trimestru." />
      </div>
      <Panel flush>
        <FilterBar action={base} q={q} resetHref={`${base}?tab=${tab}`} placeholder="Caută după partener, chitanță, note…">
          <input type="hidden" name="tab" value={tab} />
          <FilterSelect name="partner" value={partner} label={cfg.partner} options={partnerOpts} />
          <FilterSelect name="method" value={method} label="Modalitate" options={PAYMENT_METHODS} />
          <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" aria-label="De la" />
          <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Până la" />
        </FilterBar>
        <DataTable columns={columns} rows={pageRows} rowKey={(p) => p.id} empty={<EmptyState icon={Wallet} title="Nicio înregistrare" text={tab === "clienti" ? "Încasările apar aici când le înregistrezi pe facturile clienților." : "Plățile apar aici când le înregistrezi pe facturile primite."} />} />
        <Pagination total={rows.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `${base}${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
