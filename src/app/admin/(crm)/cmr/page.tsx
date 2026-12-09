import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { DataTable, EmptyState, FilterBar, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import type { CmrData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "CMR" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function CmrListPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows, total } = await store.list<CmrData>("cmr", { search: q || undefined, limit: PER_PAGE, offset: (page - 1) * PER_PAGE, order: "created_desc" });
  const columns: Column<TmsRecord<CmrData>>[] = [
    { key: "nr", label: "Serie / Număr", render: (r) => <Link href={`/admin/cmr/${r.id}`} className="row-link whitespace-nowrap">{r.number}</Link> },
    { key: "sender", label: "Expeditor", render: (r) => r.data.sender.name },
    { key: "consignee", label: "Destinatar", render: (r) => r.data.consignee.name },
    { key: "carrier", label: "Transportator", hideBelow: "md", render: (r) => <span className="muted">{r.data.carrierName ?? "—"}</span> },
    { key: "pickup", label: "Locație preluare", hideBelow: "lg", render: (r) => <span className="muted">{[r.data.pickup.place, r.data.pickup.date ? fmtDate(r.data.pickup.date) : ""].filter(Boolean).join(" · ") || "—"}</span> },
    { key: "delivery", label: "Locație livrare", hideBelow: "lg", render: (r) => <span className="muted">{r.data.delivery.place ?? "—"}</span> },
    { key: "order", label: "Comandă", hideBelow: "md", render: (r) => (r.data.orderId ? <Link href={`/admin/comenzi/${r.data.orderId}`} className="row-link">Vezi</Link> : "—") },
  ];
  return (
    <>
      <PageHeader
        title="CMR"
        subtitle="Scrisori de transport CMR. Pentru o comandă poți printa CMR-ul direct din pagina comenzii."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Gestiune" }, { label: "CMR" }]}
        actions={
          <Link href="/admin/cmr/noua" className="a-btn a-btn-primary">
            <Plus size={15} /> Adaugă CMR
          </Link>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/cmr" q={q} placeholder="Caută după număr, expeditor, destinatar…" />
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={FileText}
              title={q ? "Niciun CMR găsit" : "Niciun CMR încă"}
              action={
                <Link href="/admin/cmr/noua" className="a-btn a-btn-primary">
                  <Plus size={15} /> Adaugă CMR
                </Link>
              }
            />
          }
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/cmr${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
