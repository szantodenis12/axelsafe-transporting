import type { Metadata } from "next";
import Link from "next/link";
import { FileWarning, Plus, ReceiptText, Truck } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, StatRow, qs, type Column } from "@/components/admin/kit";
import { ActionForm, AutoSubmitSelect } from "@/components/admin/kit/client";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { ORDER_STATUS, TRANSPORT_TYPES, orderMargin, type RouteData, type CarrierData, type ClientData, type OrderData, type VehicleData } from "@/lib/tms/kinds";
import { normPlate, orderPlates, plateMatches } from "@/lib/tms/plates";
import { isLocked } from "@/lib/tms/lock";
import { searchText, normalise } from "@/lib/tms/search";
import { TripProgressBar } from "@/components/admin/TripProgressBar";
import { LockIcon } from "@/components/admin/LockNotice";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { nowMs } from "@/lib/tms/order-map";
import { computeProgress, TRIP_STATUS_TONE } from "@/lib/tms/progress";
import { setOrderStatus } from "./actions";

export const metadata: Metadata = { title: "Comenzi" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

const loadDate = (o: OrderData) => o.stops.find((s) => s.kind === "load")?.date;
const unloadDate = (o: OrderData) => [...o.stops].reverse().find((s) => s.kind === "unload")?.date;

export default async function OrdersPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const type = one(sp.type);
  const clientId = one(sp.client);
  const carrierId = one(sp.carrier);
  const from = one(sp.from);
  const to = one(sp.to);
  const plateQ = one(sp.plate).slice(0, 30);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();

  const where: Record<string, string> = {};
  if (type) where.transportType = type;
  if (clientId) where.clientId = clientId;
  if (carrierId) where.carrierId = carrierId;
  const [{ rows: found }, clients, carriers, vehicles] = await Promise.all([
    // free-text search is applied below (so plates match regardless of spaces / dashes)
    store.list<OrderData>("order", { status: status || undefined, where: Object.keys(where).length ? where : undefined, limit: 10_000, order: "created_desc" }),
    store.all<ClientData>("client"),
    store.all<CarrierData>("carrier"),
    store.all<VehicleData>("vehicle"),
  ]);
  const vehiclePlate = new Map(vehicles.map((v) => [v.id, v.data.plate]));
  const terms = q ? normalise(q).split(" ").filter(Boolean) : [];
  const qPlate = normPlate(q);
  const rowsAll = found
    .filter((o) => (!from || o.data.date >= from) && (!to || o.data.date <= to))
    .filter((o) => !plateQ || plateMatches(orderPlates(o.data, vehiclePlate), plateQ))
    .filter((o) => {
      if (!terms.length) return true;
      const hay = searchText(o);
      if (terms.every((t) => hay.includes(t))) return true;
      // "cj85sjz" / "CJ-85-SJZ" typed in the main box still finds the plate
      return qPlate.length >= 3 && orderPlates(o.data, vehiclePlate).some((pl) => pl.includes(qPlate));
    })
    .sort((a, b) => (b.data.date.localeCompare(a.data.date) || (b.number ?? "").localeCompare(a.number ?? "", "ro", { numeric: true })));
  const total = rowsAll.length;
  const rows = rowsAll.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // % done for in-transit orders of this page (saved route geometry when there is one; cached live ETA is not refreshed here)
  const transit = rows.filter((o) => (o.status === "in_progress" || o.status === "loaded") && o.data.lastPosition);
  const routeIds = [...new Set(transit.map((o) => o.data.routeId).filter((x): x is string => !!x))];
  const routeById = new Map((routeIds.length ? await store.getMany<RouteData>(routeIds) : []).filter((r) => r.kind === "route").map((r) => [r.id, r.data]));
  const nowTs = nowMs();
  const progressById = new Map(transit.flatMap((o) => { const route = o.data.routeId ? routeById.get(o.data.routeId) : undefined; const p = computeProgress({ d: o.data, geometry: route?.geometry, route, now: nowTs }); return p ? [[o.id, p] as const] : []; }));

  const clientName = new Map(clients.map((c) => [c.id, c.data.name]));
  const carrierName = new Map(carriers.map((c) => [c.id, c.data.name]));

  const revenue = sumByCurrency(rowsAll.filter((o) => o.status !== "cancelled").map((o) => ({ amount: orderMargin(o.data)?.revenue ?? o.data.client.price ?? 0, currency: o.data.client.currency })));
  const cost = sumByCurrency(rowsAll.filter((o) => o.status !== "cancelled" && o.data.transportType !== "road_own_fleet").map((o) => ({ amount: o.data.carrier.price ?? 0, currency: o.data.carrier.currency })));
  const profit = sumByCurrency(rowsAll.filter((o) => o.status !== "cancelled").flatMap((o) => { const m = orderMargin(o.data); return m ? [{ amount: m.margin, currency: m.currency }] : []; }));

  const columns: Column<TmsRecord<OrderData>>[] = [
    { key: "nr", label: "Nr.", render: (r) => <Link href={`/admin/comenzi/${r.id}`} className="row-link whitespace-nowrap">{r.number}{isLocked("order", r) ? <> <LockIcon /></> : null}</Link> },
    { key: "ref", label: "Ref. client", hideBelow: "lg", render: (r) => <span className="muted">{r.data.clientRef ?? "—"}</span> },
    { key: "type", label: "Tip transport", hideBelow: "xl", render: (r) => <span className="muted whitespace-nowrap">{TRANSPORT_TYPES[r.data.transportType]}</span> },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <ActionForm action={setOrderStatus}>
          <input type="hidden" name="id" value={r.id} />
          <AutoSubmitSelect name="status" defaultValue={r.status} aria-label={`Status ${r.number}`} className="a-select a-input-sm w-auto min-w-[150px]">
            {Object.entries(ORDER_STATUS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </AutoSubmitSelect>
          {progressById.get(r.id) ? (
            <span className="mt-1 flex items-center gap-2 text-[0.75rem] text-ink-3" title="Parcurs din cursă (GPS)">
              <span className="tabular">{progressById.get(r.id)!.pct}%</span>
              <TripProgressBar pct={progressById.get(r.id)!.pct} tone={progressById.get(r.id)!.status ? TRIP_STATUS_TONE[progressById.get(r.id)!.status!] : "blue"} className="!h-1 w-16" />
            </span>
          ) : null}
        </ActionForm>
      ),
    },
    { key: "date", label: "Dată", render: (r) => <span className="whitespace-nowrap">{fmtDate(r.data.date)}</span> },
    { key: "route", label: "Rută A → B", render: (r) => <span className="whitespace-nowrap">{r.data.route?.from ?? "—"} → {r.data.route?.to ?? "—"}</span> },
    { key: "km", label: "KM", num: true, render: (r) => (r.data.route?.km ? <span className="tabular">{r.data.route.km.toLocaleString("ro-RO")}</span> : <span className="muted">—</span>) },
    { key: "dates", label: "Încărcare / Descărcare", hideBelow: "md", render: (r) => <span className="muted whitespace-nowrap tabular">{fmtDate(loadDate(r.data))} / {fmtDate(unloadDate(r.data))}</span> },
    { key: "plate", label: "Nr. auto", hideBelow: "lg", render: (r) => <span className="tabular whitespace-nowrap">{r.data.vehicle.plate ?? "—"}</span> },
    { key: "trailer", label: "Nr. remorcă", hideBelow: "lg", render: (r) => <span className="tabular whitespace-nowrap">{r.data.vehicle.trailerPlate ?? "—"}</span> },
    { key: "client", label: "Client", render: (r) => (r.data.clientId ? <Link href={`/admin/clienti/${r.data.clientId}`} className="row-link">{clientName.get(r.data.clientId) ?? "—"}</Link> : "—") },
    { key: "rev", label: "Venit", num: true, render: (r) => <span className="whitespace-nowrap">{fmtMoney(r.data.client.price, r.data.client.currency)}</span> },
    { key: "carrier", label: "Transportator", hideBelow: "lg", render: (r) => (r.data.transportType === "road_own_fleet" ? <Badge tone="teal">Flotă proprie</Badge> : r.data.carrierId ? carrierName.get(r.data.carrierId) ?? "—" : "—") },
    { key: "cost", label: "Cost", num: true, hideBelow: "lg", render: (r) => (r.data.transportType === "road_own_fleet" ? "—" : <span className="whitespace-nowrap">{fmtMoney(r.data.carrier.price, r.data.carrier.currency)}</span>) },
    {
      key: "margin",
      label: "Marjă",
      num: true,
      hideBelow: "md",
      render: (r) => {
        const m = orderMargin(r.data);
        return m ? <span className="whitespace-nowrap" style={{ color: m.margin < 0 ? "var(--tone-red-fg)" : undefined }}>{fmtMoney(m.margin, m.currency)}</span> : "—";
      },
    },
    { key: "inv", label: "Factură", hideBelow: "xl", render: (r) => (r.data.invoiceIds?.length ? <Badge tone="green">Da</Badge> : <Badge tone="grey">Nu</Badge>) },
    { key: "docs", label: "Doc.", num: true, hideBelow: "xl", render: (r) => r.data.files?.length ?? 0 },
  ];

  return (
    <>
      <PageHeader
        title="Comenzi"
        subtitle="Toate comenzile de transport: client, transportator, rută, venit, cost și marjă."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Gestiune" }, { label: "Comenzi" }]}
        actions={
          <>
            <Link href="/admin/comenzi/nefacturate" className="a-btn">
              <ReceiptText size={15} /> Nefacturate
            </Link>
            <Link href="/admin/comenzi/documente-lipsa" className="a-btn">
              <FileWarning size={15} /> Documente lipsă
            </Link>
            <Link href="/admin/comenzi/noua" className="a-btn a-btn-primary">
              <Plus size={15} /> Adaugă comandă
            </Link>
          </>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/comenzi" q={q} placeholder="Caută după număr, referință, rută, nr. auto…">
          <FilterSelect name="status" value={status} label="Status" options={ORDER_STATUS} />
          <FilterSelect name="type" value={type} label="Tip transport" options={TRANSPORT_TYPES} />
          <FilterSelect name="client" value={clientId} label="Client" options={clients.map((c) => [c.id, c.data.name] as [string, string])} />
          <FilterSelect name="carrier" value={carrierId} label="Transportator" options={carriers.map((c) => [c.id, c.data.name] as [string, string])} />
          <input type="search" name="plate" defaultValue={plateQ} placeholder="Nr. auto / remorcă" className="a-input a-input-sm w-[160px]" aria-label="Nr. auto (camion sau remorcă)" autoCapitalize="characters" />
          <label className="flex items-center gap-1.5 text-[0.8125rem] text-ink-3">
            De la
            <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" />
          </label>
          <label className="flex items-center gap-1.5 text-[0.8125rem] text-ink-3">
            Până la
            <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" />
          </label>
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={Truck}
              title={q || plateQ || status || type || clientId || carrierId || from || to ? "Nicio comandă găsită" : "Nicio comandă încă"}
              text="Adaugă prima comandă sau transform o cotație în comandă."
              action={
                <Link href="/admin/comenzi/noua" className="a-btn a-btn-primary">
                  <Plus size={15} /> Adaugă comandă
                </Link>
              }
            />
          }
        />
        {total ? (
          <div className="grid gap-x-8 border-t border-line px-5 py-3 sm:grid-cols-3">
            <StatRow label={`Venit (${total} comenzi)`} value={fmtByCurrency(revenue)} />
            <StatRow label="Cost" value={fmtByCurrency(cost)} />
            <StatRow label="Marjă" value={fmtByCurrency(profit)} strong />
          </div>
        ) : null}
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/comenzi${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
