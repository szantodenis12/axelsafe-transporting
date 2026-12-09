import type { Metadata } from "next";
import Link from "next/link";
import { Plus, ShieldAlert } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { INCIDENT_STATUS, INCIDENT_TYPES, type IncidentData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";

export const metadata: Metadata = { title: "Incidente" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const KIND_LABEL = { client: "Client", carrier: "Transportator", driver: "Șofer" } as const;

export default async function IncidentsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const type = one(sp.type);
  const kind = one(sp.kind);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const where: Record<string, string> = {};
  if (type) where.type = type;
  if (kind) where.partnerKind = kind;
  const { rows, total } = await store.list<IncidentData>("incident", {
    search: q || undefined,
    status: status || undefined,
    where: Object.keys(where).length ? where : undefined,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    order: "number_desc",
  });

  const columns: Column<TmsRecord<IncidentData>>[] = [
    {
      key: "nr",
      label: "Număr",
      render: (r) => (
        <Link href={`/admin/incidente/${r.id}`} className="row-link">
          {r.number ?? "—"}
        </Link>
      ),
    },
    { key: "date", label: "Data", render: (r) => <span className="tabular">{fmtDate(r.data.date)}</span> },
    { key: "type", label: "Tip", render: (r) => INCIDENT_TYPES[r.data.type] ?? r.data.type },
    {
      key: "partner",
      label: "Partener",
      render: (r) => (
        <span>
          {r.data.partnerName ?? "—"}
          {r.data.partnerKind ? <span className="muted"> · {KIND_LABEL[r.data.partnerKind]}</span> : null}
        </span>
      ),
    },
    {
      key: "order",
      label: "Comandă",
      hideBelow: "md",
      render: (r) =>
        r.data.orderId ? (
          <Link href={`/admin/comenzi/${r.data.orderId}`} className="row-link">
            Vezi comanda
          </Link>
        ) : (
          <span className="muted">—</span>
        ),
    },
    { key: "cost", label: "Cost", num: true, hideBelow: "md", render: (r) => (r.data.cost != null ? <span className="tabular whitespace-nowrap">{fmtMoney(r.data.cost, r.data.currency)}</span> : "—") },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="incident" status={r.status} /> },
  ];

  const add = (
    <Link href="/admin/incidente/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă incident
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Incidente"
        subtitle="Probleme apărute cu clienți, transportatori sau șoferi: întârzieri, daune, plăți."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Incidente" }]}
        actions={add}
      />
      <Panel flush>
        <FilterBar action="/admin/incidente" q={q} placeholder="Caută după număr, partener, descriere…">
          <FilterSelect name="status" value={status} label="Status" options={INCIDENT_STATUS} />
          <FilterSelect name="type" value={type} label="Tip" options={INCIDENT_TYPES} />
          <FilterSelect name="kind" value={kind} label="Partener" options={KIND_LABEL} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={ShieldAlert} title={q || status || type || kind ? "Niciun incident găsit" : "Niciun incident înregistrat"} text="Înregistrează incidentele ca să ai istoricul lor pe partener și pe comandă." action={add} />}
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/incidente${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
