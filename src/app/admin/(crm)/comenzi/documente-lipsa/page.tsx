import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2 } from "lucide-react";
import { Badge, DataTable, EmptyState, PageHeader, Panel, StatusBadge, type Column } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { ORDER_DOC_TYPES, type ClientData, type OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { KEY_DOCS, missingDocs } from "../_components/status";

export const metadata: Metadata = { title: "Comenzi cu documente lipsă" };

export default async function MissingDocsPage() {
  const { store } = await tms();
  const [orders, clients] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client")]);
  const names = new Map(clients.map((c) => [c.id, c.data.name]));
  const rows = orders
    .filter((o) => o.status !== "cancelled" && o.status !== "no_invoice" && missingDocs(o.data).length > 0)
    .sort((a, b) => b.data.date.localeCompare(a.data.date));
  const cols: Column<TmsRecord<OrderData>>[] = [
    { key: "n", label: "Nr.", render: (r) => <Link href={`/admin/comenzi/${r.id}?tab=docs`} className="row-link whitespace-nowrap">{r.number}</Link> },
    { key: "d", label: "Dată", render: (r) => fmtDate(r.data.date) },
    { key: "s", label: "Status", render: (r) => <StatusBadge kind="order" status={r.status} /> },
    { key: "c", label: "Client", hideBelow: "md", render: (r) => (r.data.clientId ? names.get(r.data.clientId) ?? "—" : "—") },
    ...KEY_DOCS.map<Column<TmsRecord<OrderData>>>((k) => ({
      key: k,
      label: ORDER_DOC_TYPES[k],
      render: (r) => (missingDocs(r.data).includes(k) ? <Badge tone="red">Lipsă</Badge> : r.data.transportType === "road_own_fleet" && (k === "carrier_confirmation" || k === "carrier_invoice") ? <span className="muted">—</span> : <Badge tone="green">Încărcat</Badge>),
    })),
  ];
  return (
    <>
      <PageHeader
        title="Comenzi cu documente lipsă"
        subtitle="Confirmare client, confirmare transportator, CMR și factura transportatorului."
        crumbs={[{ href: "/admin/comenzi", label: "Comenzi" }, { label: "Documente lipsă" }]}
      />
      <Panel flush>
        <DataTable columns={cols} rows={rows} rowKey={(r) => r.id} empty={<EmptyState icon={FileCheck2} title="Nicio comandă cu documente lipsă" />} />
        <p className="border-t border-line px-5 py-3 text-[0.8125rem] text-ink-3">{rows.length} comenzi</p>
      </Panel>
    </>
  );
}
