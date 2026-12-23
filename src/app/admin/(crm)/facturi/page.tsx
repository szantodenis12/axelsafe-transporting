import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, FileText, Plus, Wallet } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, Kpi, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { EFACTURA_STATUS, INVOICE_DOC_TYPES, INVOICE_STATUS, round2, today, type ClientData, type InvoiceData } from "@/lib/tms/kinds";
import { isLocked } from "@/lib/tms/lock";
import { LockIcon } from "@/components/admin/LockNotice";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { dueAfterSend, isReceivable } from "./shared";

export const metadata: Metadata = { title: "Facturi clienți" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default async function InvoicesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const ef = one(sp.ef);
  const client = one(sp.client);
  const from = one(sp.from);
  const to = one(sp.to);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const [all, clients] = await Promise.all([store.all<InvoiceData>("invoice"), store.all<ClientData>("client")]);
  const t = today();

  const needle = norm(q);
  const rows = all
    .filter((r) => (!status || r.status === status) && (!ef || r.data.efactura === ef) && (!client || r.data.partnerId === client) && (!from || r.data.issueDate >= from) && (!to || r.data.issueDate <= to))
    .filter((r) => !needle || norm([r.number, r.data.partnerName, r.data.awb, r.data.buyerRef, r.data.lines.map((l) => `${l.service} ${l.description ?? ""}`).join(" ")].join(" ")).includes(needle))
    .sort((a, b) => b.data.issueDate.localeCompare(a.data.issueDate) || (b.number ?? "").localeCompare(a.number ?? "", "ro", { numeric: true }));

  const open = rows.filter((r) => isReceivable(r.data, r.status) && (r.status === "unpaid" || r.status === "partial"));
  const rem = (r: TmsRecord<InvoiceData>) => round2(r.data.totals.total - r.data.paid);
  const overdue = (r: TmsRecord<InvoiceData>) => open.includes(r) && dueAfterSend(r.data) < t;
  const toCollect = sumByCurrency(open.map((r) => ({ amount: rem(r), currency: r.data.currency })));
  const late = sumByCurrency(open.filter(overdue).map((r) => ({ amount: rem(r), currency: r.data.currency })));
  const lateCount = open.filter(overdue).length;

  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const columns: Column<TmsRecord<InvoiceData>>[] = [
    {
      key: "number",
      label: "Serie / Număr",
      render: (r) => (
        <Link href={`/admin/facturi/${r.id}`} className="row-link tabular">
          {r.number}{isLocked("invoice", r) ? <> <LockIcon /></> : null}
        </Link>
      ),
    },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="invoice" status={r.status} /> },
    { key: "ef", label: "Status e-Factura", hideBelow: "md", render: (r) => <StatusBadge kind="efactura" status={r.data.efactura} /> },
    { key: "type", label: "Tip document", hideBelow: "lg", render: (r) => <span className="muted">{INVOICE_DOC_TYPES[r.data.docType]}</span> },
    { key: "partner", label: "Partener", render: (r) => <Link href={`/admin/clienti/${r.data.partnerId}`} className="row-link">{r.data.partnerName ?? "—"}</Link> },
    { key: "total", label: "Sumă facturată", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.data.totals.total)}</span> },
    { key: "cur", label: "Monedă", hideBelow: "sm", render: (r) => r.data.currency },
    { key: "issue", label: "Emitere", hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.data.issueDate)}</span> },
    {
      key: "due",
      label: "Scadență",
      render: (r) => {
        const late = overdue(r);
        return (
          <span className="tabular whitespace-nowrap" style={late ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>
            {fmtDate(r.data.dueDate)}
            {late ? <span className="ml-1.5 align-middle"><Badge tone="red">Restantă</Badge></span> : null}
          </span>
        );
      },
    },
    { key: "sent", label: "Expediere", hideBelow: "lg", render: (r) => <span className="muted tabular whitespace-nowrap">{r.data.sentDate ? `${fmtDate(r.data.sentDate)} → ${fmtDate(dueAfterSend(r.data))}` : "—"}</span> },
    { key: "user", label: "Utilizator", hideBelow: "xl", render: (r) => <span className="muted">{r.createdBy ?? "—"}</span> },
  ];
  const clientOptions = clients.map((c) => [c.id, c.data.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro"));
  const addBtn = (
    <Link href="/admin/facturi/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă factură
    </Link>
  );

  return (
    <>
      <PageHeader
        title="Facturi clienți"
        subtitle="Facturile emise, încasările și starea e-Factura. Numerotarea pe serii este continuă."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "Facturi clienți" }]}
        actions={
          <>
            <Link href="/admin/facturi/noua?docType=proforma" className="a-btn">Proformă</Link>
            {addBtn}
          </>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Kpi icon={Wallet} label="De încasat" tone="blue" value={<span className="text-[1.25rem]">{fmtByCurrency(toCollect)}</span>} hint={`${open.length} facturi deschise (fără proforme și storno)`} />
        <Kpi icon={AlertTriangle} label="Restante" tone={lateCount ? "red" : "green"} value={<span className="text-[1.25rem]">{fmtByCurrency(late)}</span>} hint={`${lateCount} facturi cu scadența depășită`} />
      </div>
      <Panel flush>
        <FilterBar action="/admin/facturi" q={q} placeholder="Caută după număr, client, serviciu, AWB…">
          <FilterSelect name="status" value={status} label="Status" options={INVOICE_STATUS} />
          <FilterSelect name="ef" value={ef} label="e-Factura" options={EFACTURA_STATUS} />
          <FilterSelect name="client" value={client} label="Client" options={clientOptions} />
          <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" aria-label="Emise de la" />
          <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Emise până la" />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={pageRows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={FileText} title={q || status || ef || client || from || to ? "Nicio factură găsită" : "Nicio factură emisă încă"} text="Emite facturi direct din comenzile finalizate sau de aici." action={addBtn} />}
        />
        <Pagination total={rows.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/facturi${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
