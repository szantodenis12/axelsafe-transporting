import Link from "next/link";
import { ArrowRight, Truck } from "lucide-react";
import { DataTable, EmptyState, StatusBadge, type Column } from "@/components/admin/kit";
import type { TruckRow } from "./live";

export function TodayTrucks({ rows, upcoming }: { rows: TruckRow[]; upcoming: boolean }) {
  const columns: Column<TruckRow>[] = [
    { key: "plate", label: "Nr. auto", render: (r) => <span className="whitespace-nowrap font-medium">{r.plate}</span> },
    { key: "carrier", label: "Transportator", hideBelow: "md", render: (r) => <span className="block max-w-[200px] truncate">{r.carrier}</span> },
    {
      key: "order",
      label: "Comandă",
      render: (r) => (
        <Link href={`/admin/comenzi/${r.orderId}`} className="row-link whitespace-nowrap">
          {r.orderNumber}
        </Link>
      ),
    },
    { key: "doing", label: "Ce face azi", render: (r) => r.doing },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="order" status={r.status} /> },
    {
      key: "go",
      label: <span className="sr-only">Deschide</span>,
      render: (r) => (
        <Link href={`/admin/comenzi/${r.orderId}`} className="a-btn a-btn-sm a-btn-ghost" aria-label={`Deschide comanda ${r.orderNumber}`}>
          <ArrowRight size={14} aria-hidden />
        </Link>
      ),
    },
  ];
  return (
    <>
      {upcoming && rows.length ? <p className="border-b border-line px-5 py-3 text-[0.8125rem] text-ink-3">Nicio activitate azi. Mai jos sunt camioanele cu opriri în următoarele 3 zile.</p> : null}
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.key} empty={<EmptyState icon={Truck} title="Niciun camion programat" text="Nicio comandă activă și nicio oprire în următoarele 3 zile." />} />
    </>
  );
}
