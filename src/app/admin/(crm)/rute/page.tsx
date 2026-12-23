import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Route as RouteIcon } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { fmtDate, fmtNum } from "@/lib/tms/format";
import type { RouteData } from "@/lib/tms/kinds";
import { fmtDuration, PROVIDER_LABEL } from "@/lib/tms/route-format";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "Rute" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const ends = (d: RouteData) => `${d.points[0]?.label || "Origine"} → ${d.points[d.points.length - 1]?.label || "Destinație"}`;

export default async function RoutesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows, total } = await store.list<RouteData>("route", { search: q || undefined, limit: PER_PAGE, offset: (page - 1) * PER_PAGE, order: "updated_desc" });

  const columns: Column<TmsRecord<RouteData>>[] = [
    {
      key: "name",
      label: "Denumire",
      render: (r) => (
        <Link href={`/admin/rute/${r.id}`} className="row-link">
          {r.data.name}
        </Link>
      ),
    },
    { key: "ends", label: "Origine → Destinație", hideBelow: "md", render: (r) => <span className="muted">{ends(r.data)}</span> },
    { key: "km", label: "Distanță", num: true, render: (r) => <span className="tabular whitespace-nowrap">{r.data.distanceKm != null ? `${fmtNum(r.data.distanceKm, 0)} km` : "—"}</span> },
    { key: "dur", label: "Durată", hideBelow: "sm", render: (r) => <span className="whitespace-nowrap">{fmtDuration(r.data.durationMin)}</span> },
    {
      key: "prov",
      label: "Calcul",
      hideBelow: "lg",
      render: (r) =>
        r.data.provider ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            {PROVIDER_LABEL[r.data.provider] ?? r.data.provider}
            {r.data.approximate ? <Badge tone="amber">aproximativ</Badge> : null}
          </span>
        ) : (
          <span className="muted">necalculată</span>
        ),
    },
    { key: "date", label: "Calculată la", hideBelow: "lg", render: (r) => <span className="muted">{fmtDate(r.data.computedAt)}</span> },
  ];

  return (
    <>
      <PageHeader
        title="Rute"
        subtitle="Trasee salvate cu kilometri și durată. Le alegi în comenzi și le trimiți șoferului."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Gestiune" }, { label: "Rute" }]}
        actions={
          <Link href="/admin/rute/noua" className="a-btn a-btn-primary">
            <Plus size={15} aria-hidden /> Rută nouă
          </Link>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/rute" q={q} placeholder="Caută după denumire…" />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={RouteIcon} title={q ? "Nicio rută găsită" : "Nicio rută salvată încă"} text="Creează o rută pe hartă și folosește-o în comenzi." action={<Link href="/admin/rute/noua" className="a-btn a-btn-primary"><Plus size={15} aria-hidden /> Rută nouă</Link>} />}
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/rute${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
