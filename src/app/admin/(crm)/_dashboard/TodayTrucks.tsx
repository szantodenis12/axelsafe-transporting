import Link from "next/link";
import { ArrowRight, Truck } from "lucide-react";
import { Badge, DataTable, EmptyState, StatusBadge, type Column } from "@/components/admin/kit";
import { TripProgressBar } from "@/components/admin/TripProgressBar";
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
    {
      key: "progress",
      label: "Parcurs / ETA",
      hideBelow: "md",
      render: (r) =>
        r.progress ? (
          <div className="min-w-[150px]">
            <div className="mb-1 flex items-center justify-between gap-2 text-[0.8125rem]">
              <span className="tabular font-medium">{r.progress.pct}%{r.progress.estimate ? <span className="ml-1 text-[0.6875rem] font-normal text-ink-3">est.</span> : null}</span>
              {r.progress.label ? <Badge tone={r.progress.tone}>{r.progress.label}</Badge> : null}
            </div>
            <TripProgressBar pct={r.progress.pct} tone={r.progress.tone} />
            <div className="mt-1 whitespace-nowrap text-[0.75rem] text-ink-3">ETA {r.progress.eta}</div>
          </div>
        ) : (
          <span className="muted">—</span>
        ),
    },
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
