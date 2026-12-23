import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, FileText, Plus, Wallet } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, Kpi, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { CARRIER_INVOICE_STATUS, INVOICE_DOC_TYPES, round2, today, type CarrierData, type CarrierInvoiceData } from "@/lib/tms/kinds";
import { isLocked } from "@/lib/tms/lock";
import { LockIcon } from "@/components/admin/LockNotice";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "Facturi transportatori" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default async function CarrierInvoicesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const carrier = one(sp.carrier);
  const from = one(sp.from);
  const to = one(sp.to);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const [all, carriers] = await Promise.all([store.all<CarrierInvoiceData>("carrier_invoice"), store.all<CarrierData>("carrier")]);
  const t = today();
  const needle = norm(q);
  const rows = all
    .filter((r) => (!status || r.status === status) && (!carrier || r.data.partnerId === carrier) && (!from || r.data.receivedDate >= from) && (!to || r.data.receivedDate <= to))
    .filter((r) => !needle || norm(`${r.data.invoiceNumber} ${r.data.partnerName ?? ""} ${r.data.anafIndex ?? ""}`).includes(needle))
    .sort((a, b) => b.data.receivedDate.localeCompare(a.data.receivedDate));
  const open = rows.filter((r) => r.status !== "paid");
  const rem = (r: TmsRecord<CarrierInvoiceData>) => round2(r.data.totals.total - r.data.paid);
  const isLate = (r: TmsRecord<CarrierInvoiceData>) => r.data.dueDate < t;
  const toPay = sumByCurrency(open.map((r) => ({ amount: rem(r), currency: r.data.currency })));
  const late = sumByCurrency(open.filter(isLate).map((r) => ({ amount: rem(r), currency: r.data.currency })));
  const lateCount = open.filter(isLate).length;
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const columns: Column<TmsRecord<CarrierInvoiceData>>[] = [
    { key: "carrier", label: "Transportator", render: (r) => <Link href={`/admin/facturi-transportatori/${r.id}`} className="row-link">{r.data.partnerName ?? "—"}</Link> },
    { key: "number", label: "Serie / Număr", render: (r) => <span className="tabular">{r.data.invoiceNumber}{isLocked("carrier_invoice", r) ? <> <LockIcon /></> : null}</span> },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="carrier_invoice" status={r.status} /> },
    { key: "type", label: "Tip document", hideBelow: "lg", render: (r) => <span className="muted">{INVOICE_DOC_TYPES[r.data.docType]}</span> },
    { key: "issue", label: "Emitere", hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.data.issueDate)}</span> },
    { key: "recv", label: "Primire", hideBelow: "lg", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.data.receivedDate)}</span> },
    {
      key: "due",
      label: "Scadență",
      render: (r) => {
        const l = r.status !== "paid" && isLate(r);
        return (
          <span className="tabular whitespace-nowrap" style={l ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>
            {fmtDate(r.data.dueDate)}
            {l ? <span className="ml-1.5 align-middle"><Badge tone="red">Restantă</Badge></span> : null}
          </span>
        );
      },
    },
    { key: "total", label: "Total", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.data.totals.total)}</span> },
    { key: "cur", label: "Monedă", hideBelow: "sm", render: (r) => r.data.currency },
    { key: "agent", label: "Agent", hideBelow: "xl", render: (r) => <span className="muted">{r.createdBy ?? "—"}</span> },
  ];
  const add = (
    <Link href="/admin/facturi-transportatori/noua" className="a-btn a-btn-primary"><Plus size={15} /> Încarcă factura de la transportator</Link>
  );
  return (
    <>
      <PageHeader title="Facturi transportatori" subtitle="Facturile primite de la transportatori și plățile către ei." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "Facturi transportatori" }]} actions={add} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Kpi icon={Wallet} label="De plătit" tone="blue" value={<span className="text-[1.25rem]">{fmtByCurrency(toPay)}</span>} hint={`${open.length} facturi neachitate`} />
        <Kpi icon={AlertTriangle} label="Restante" tone={lateCount ? "red" : "green"} value={<span className="text-[1.25rem]">{fmtByCurrency(late)}</span>} hint={`${lateCount} facturi cu scadența depășită`} />
      </div>
      <Panel flush>
        <FilterBar action="/admin/facturi-transportatori" q={q} placeholder="Caută după transportator sau număr factură…">
          <FilterSelect name="status" value={status} label="Status" options={CARRIER_INVOICE_STATUS} />
          <FilterSelect name="carrier" value={carrier} label="Transportator" options={carriers.map((c) => [c.id, c.data.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro"))} />
          <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" aria-label="Primite de la" />
          <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Primite până la" />
        </FilterBar>
        <DataTable columns={columns} rows={pageRows} rowKey={(r) => r.id} empty={<EmptyState icon={FileText} title={q || status || carrier ? "Nicio factură găsită" : "Nicio factură de la transportatori"} text="Încarcă facturile primite ca să știi ce ai de plătit și când." action={add} />} />
        <Pagination total={rows.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/facturi-transportatori${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
