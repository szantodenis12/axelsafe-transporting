import Link from "next/link";
import { Gauge } from "lucide-react";
import { DataTable, EmptyState, Panel, type Column } from "@/components/admin/kit";
import { loadEurConverter, vehicleCosts, type VehicleCostRow } from "@/lib/tms/costs";
import { addMonths } from "@/lib/tms/fleet";
import { fmtDate, fmtInt, fmtNum } from "@/lib/tms/format";
import { today, type ExpenseData, type OrderData, type VehicleData, type VendorInvoiceData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";

const isoOk = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Default period of the panel: the last 3 months. */
export function defaultCostPeriod(from?: string, to?: string) {
  const t = isoOk(to) ? (to as string) : today();
  const f = isoOk(from) ? (from as string) : addMonths(t, -3);
  return f <= t ? { from: f, to: t } : { from: t, to: f };
}

const eur = (n: number | null, d = 2) => (n == null ? "—" : fmtNum(n, d));

/**
 * "Cost pe km pe camion": costs (expenses + vendor invoices with a vehicle), km of the orders driven and revenue, in EUR.
 * `vehicleId` limits it to one vehicle (card on the vehicle page); `filters` renders the from/to form (GET).
 */
export async function CostPerKmPanel({
  store,
  from,
  to,
  vehicleId,
  filters,
}: {
  store: TmsStore;
  from: string;
  to: string;
  vehicleId?: string;
  filters?: { action: string; fromName: string; toName: string; hidden: Record<string, string> };
}) {
  const where = vehicleId ? { vehicleId } : undefined;
  const [vehicles, orders, expenses, invoices, toEur] = await Promise.all([
    store.all<VehicleData>("vehicle"),
    store.all<OrderData>("order"),
    store.all<ExpenseData>("expense", where),
    store.all<VendorInvoiceData>("vendor_invoice", where),
    loadEurConverter(),
  ]);
  const rows = vehicleCosts({ vehicles, orders, expenses, invoices, from, to, toEur, vehicleId });

  const columns: Column<VehicleCostRow>[] = [
    {
      key: "vehicle",
      label: "Vehicul",
      render: (r) => (
        <div>
          <Link href={`/admin/flota/${r.vehicleId}`} className="row-link tabular">
            {r.plate}
          </Link>
          <span className="block text-[0.8125rem] text-ink-3">{r.make}</span>
          {r.byCategory.length ? (
            <details className="mt-1 text-[0.8125rem]">
              <summary className="cursor-pointer text-ink-3">Pe categorii</summary>
              <ul className="mt-1 space-y-0.5">
                {r.byCategory.map((c) => (
                  <li key={c.category} className="flex justify-between gap-4 text-ink-2">
                    <span>{c.category}</span>
                    <span className="tabular whitespace-nowrap">{fmtNum(c.eur)} EUR</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      ),
    },
    {
      key: "km",
      label: "Km (curse)",
      num: true,
      render: (r) => (
        <span className="tabular whitespace-nowrap">
          {fmtInt(r.km)}
          <span className="block text-[0.8125rem] text-ink-3">{r.trips} {r.trips === 1 ? "cursă" : "curse"}</span>
        </span>
      ),
    },
    {
      key: "cost",
      label: "Costuri (EUR)",
      num: true,
      hideBelow: "sm",
      render: (r) => (
        <span className="tabular whitespace-nowrap" title={r.missingRate ? `${r.missingRate} documente fără curs BNR nu sunt incluse.` : undefined}>
          {eur(r.costEur)}
          {r.missingRate ? " *" : ""}
          <span className="block text-[0.8125rem] text-ink-3">{r.docs} documente</span>
        </span>
      ),
    },
    { key: "cpk", label: "Cost / km", num: true, render: (r) => <span className="tabular whitespace-nowrap font-semibold">{eur(r.costPerKm)}</span> },
    { key: "rpk", label: "Venit / km", num: true, hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{eur(r.revenuePerKm)}</span> },
    {
      key: "mpk",
      label: "Marjă / km",
      num: true,
      hideBelow: "md",
      render: (r) => (
        <span className="tabular whitespace-nowrap" style={r.marginPerKm == null ? undefined : { color: r.marginPerKm < 0 ? "var(--tone-red-fg)" : "var(--tone-green-fg)" }}>
          {eur(r.marginPerKm)}
        </span>
      ),
    },
  ];

  const form = filters ? (
    <form action={filters.action} method="get" className="flex flex-wrap items-center gap-2">
      {Object.entries(filters.hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="date" name={filters.fromName} defaultValue={from} className="a-input a-input-sm w-auto" aria-label="Cost pe km: de la data" />
      <input type="date" name={filters.toName} defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Cost pe km: până la data" />
      <button type="submit" className="a-btn a-btn-sm">
        Aplică
      </button>
    </form>
  ) : null;

  return (
    <Panel
      flush
      title="Cost pe km pe camion"
      subtitle={`${fmtDate(from)} – ${fmtDate(to)} · în EUR, fără TVA`}
      actions={form}
    >
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.vehicleId}
        empty={<EmptyState icon={Gauge} title="Nicio cheltuială sau cursă cu vehicul în perioadă" text="Alege vehiculul la cheltuieli și la comenzi ca să vezi costul pe km." />}
      />
      <p className="border-t border-line px-4 py-3 text-[0.8125rem] text-ink-3">
        Costuri = cheltuieli și facturi de la furnizori cu vehicul, convertite în EUR cu cursul BNR din ziua documentului (altfel ultimul curs). Km = km de rută ai comenzilor descărcate sau finalizate în perioadă. Marja = venit din comenzi minus costurile vehiculului.
      </p>
    </Panel>
  );
}
