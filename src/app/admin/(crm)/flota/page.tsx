import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Truck } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fuelFills, fuelStats } from "@/lib/tms/fleet";
import { fmtDate, fmtNum } from "@/lib/tms/format";
import { OWNERSHIP, VEHICLE_STATUS, VEHICLE_TYPES, today, type CarrierData, type DriverData, type ExpenseData, type VehicleData, type VendorInvoiceData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import { alertState, daysLabel, nextAlert } from "./shared";
import { ownerOptions } from "./VehicleForm";

export const metadata: Metadata = { title: "Flotă" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function FleetPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const owner = one(sp.owner);
  const type = one(sp.type);
  const status = one(sp.status);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const where: Record<string, string> = {};
  if (owner) where.ownerId = owner;
  if (type) where.type = type;
  const [{ rows, total }, carriers, fuelExpenses, fuelInvoices, employees] = await Promise.all([
    store.list<VehicleData>("vehicle", { search: q || undefined, status: status || undefined, where: Object.keys(where).length ? where : undefined, limit: PER_PAGE, offset: (page - 1) * PER_PAGE, order: "updated_desc" }),
    store.all<CarrierData>("carrier"),
    store.all<ExpenseData>("expense", { category: "Combustibil" }),
    store.all<VendorInvoiceData>("vendor_invoice", { category: "Combustibil" }),
    store.all<DriverData>("driver"),
  ]);
  const driverName = new Map(employees.map((e) => [e.id, e.data.name]));
  const todayIso = today();
  const consumption = (id: string) => fuelStats(fuelFills(id, fuelExpenses, fuelInvoices), todayIso);
  const owners = ownerOptions(carriers);

  const columns: Column<TmsRecord<VehicleData>>[] = [
    {
      key: "plate",
      label: "Nr. înmatriculare",
      render: (r) => (
        <Link href={`/admin/flota/${r.id}`} className="row-link tabular">
          {r.data.plate}
        </Link>
      ),
    },
    { key: "make", label: "Marcă / Model", render: (r) => r.data.make },
    { key: "type", label: "Tip vehicul", hideBelow: "md", render: (r) => <span className="muted">{r.data.type ?? "—"}</span> },
    {
      key: "owner",
      label: "Proprietar",
      hideBelow: "lg",
      render: (r) => (
        <span className="muted">
          {r.data.ownerName ?? "—"}
          {r.data.ownership ? ` · ${OWNERSHIP[r.data.ownership]}` : ""}
        </span>
      ),
    },
    {
      key: "drivers",
      label: "Șoferi",
      hideBelow: "md",
      render: (r) => {
        const ids = vehicleDriverIds(r.data);
        if (!ids.length) return <span className="muted">—</span>;
        return (
          <span className="flex flex-wrap gap-x-2">
            {ids.map((did, i) => (
              <Link key={did} href={`/admin/angajati/${did}`} className="row-link whitespace-nowrap">
                {driverName.get(did) ?? "Șofer"}
                {i < ids.length - 1 ? "," : ""}
              </Link>
            ))}
          </span>
        );
      },
    },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="vehicle" status={r.data.status} /> },
    {
      key: "consumption",
      label: "Consum mediu",
      num: true,
      hideBelow: "md",
      render: (r) => {
        const c = consumption(r.id);
        const v = c.avg90 ?? c.last?.l100 ?? null;
        return v == null ? <span className="muted">—</span> : <span className="tabular whitespace-nowrap" title={c.avg90 != null ? "Medie pe 90 de zile" : "Ultimul consum"}>{fmtNum(v, 1)} l/100 km</span>;
      },
    },
    {
      key: "alert",
      label: "Următoarea expirare",
      render: (r) => {
        const a = nextAlert(r.data.alerts);
        if (!a) return <span className="muted">—</span>;
        const s = alertState(a);
        return (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={s.tone}>{a.type}</Badge>
            <span className="text-[0.8125rem] text-ink-3">
              {fmtDate(a.expiry)} · {daysLabel(s.days)}
            </span>
          </span>
        );
      },
    },
  ];

  const add = (
    <Link href="/admin/flota/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă vehicul
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Flotă"
        subtitle="Registrul vehiculelor proprii și ale subcontractorilor, cu expirările lor (ITP, asigurări, licențe)."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Flotă" }]}
        actions={add}
      />
      <Panel flush>
        <FilterBar action="/admin/flota" q={q} placeholder="Caută după număr, marcă, VIN…">
          <FilterSelect name="owner" value={owner} label="Proprietar" options={owners.map((o) => [o.id, o.name] as [string, string])} />
          <FilterSelect name="type" value={type} label="Tip" options={[...VEHICLE_TYPES].map((t) => [t, t] as [string, string])} />
          <FilterSelect name="status" value={status} label="Status" options={VEHICLE_STATUS} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Truck} title={q || owner || type || status ? "Niciun vehicul găsit" : "Niciun vehicul în registru"} text="Adaugă vehiculele proprii și ale subcontractorilor ca să urmărești expirările." action={add} />}
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/flota${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
