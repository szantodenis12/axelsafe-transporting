import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, DataTable, EmptyState, PageHeader, Panel, StatusBadge, Tabs, qs, type Column } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { COUNTRIES, today, type CarrierData, type OrderData, type QuoteData, type Stop, type VehicleData } from "@/lib/tms/kinds";
import { nowMs } from "@/lib/tms/order-map";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { normPlate } from "../flota/shared";
import { Timeline } from "./Timeline";

export const metadata: Metadata = { title: "Planificator" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DAYS = ["Lun", "Mar", "Mie", "Joi", "Vin", "Sâm", "Dum"];
const MONTHS = ["Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie", "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"];
const DONE_STATES = ["unloaded", "docs_pending", "done"];

type Item = { orderId: string; number: string; kind: Stop["kind"]; city: string; country: string; time?: string; date: string };

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const placeOf = (s: { city?: string; country?: string }) => [s.city, s.country && s.country !== "RO" ? `(${s.country})` : undefined].filter(Boolean).join(" ") || "—";

export default async function PlannerPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const t = one(sp.tab);
  const tab = t === "flota" ? "flota" : t === "calendar" ? "calendar" : "timeline";
  const { store } = await tms();
  const orders = (await store.all<OrderData>("order")).filter((o) => o.status !== "cancelled");
  const todayIso = today();

  const tabs = [
    { key: "timeline", label: "Camioane în timp", href: "/admin/planificator" },
    { key: "calendar", label: "Calendar încărcări / descărcări", href: "/admin/planificator?tab=calendar" },
    { key: "flota", label: "Planificator flotă", href: "/admin/planificator?tab=flota" },
  ];

  return (
    <>
      <PageHeader title="Planificator" subtitle="Ce se încarcă și se descarcă, și unde se eliberează fiecare vehicul." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Planificator" }]} />
      <Tabs tabs={tabs} active={tab} />
      {tab === "timeline" ? (
        <Timeline now={nowMs()} sp={sp} orders={orders} todayIso={todayIso} vehicles={await store.all<VehicleData>("vehicle")} carriers={await store.all<CarrierData>("carrier")} quotes={await store.all<QuoteData>("quote")} />
      ) : tab === "calendar" ? (
        <CalendarTab sp={sp} orders={orders} todayIso={todayIso} />
      ) : (
        <FleetTab orders={orders} todayIso={todayIso} vehicles={await store.all<VehicleData>("vehicle")} />
      )}
    </>
  );
}

/* ───────────────────────── Calendar ───────────────────────── */

function CalendarTab({ sp, orders, todayIso }: { sp: Record<string, string | string[] | undefined>; orders: TmsRecord<OrderData>[]; todayIso: string }) {
  const m = /^(\d{4})-(\d{2})$/.exec(one(sp.month));
  const year = m ? Number(m[1]) : Number(todayIso.slice(0, 4));
  const month = m ? Math.min(11, Math.max(0, Number(m[2]) - 1)) : Number(todayIso.slice(5, 7)) - 1;
  const monthKey = `${year}-${pad(month + 1)}`;
  const prev = month === 0 ? `${year - 1}-12` : `${year}-${pad(month)}`;
  const next = month === 11 ? `${year + 1}-01` : `${year}-${pad(month + 2)}`;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.day)) ? one(sp.day) : todayIso.startsWith(monthKey) ? todayIso : undefined;

  const byDate = new Map<string, Item[]>();
  for (const o of orders) {
    for (const s of o.data.stops ?? []) {
      if (!s.date || !s.date.startsWith(monthKey)) continue;
      const list = byDate.get(s.date) ?? [];
      list.push({ orderId: o.id, number: o.number ?? o.title ?? "Comandă", kind: s.kind, city: s.city, country: s.country, time: s.time, date: s.date });
      byDate.set(s.date, list);
    }
  }
  for (const list of byDate.values()) list.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));

  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday first
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const link = (over: Record<string, string | undefined>) => `/admin/planificator${qs(sp, { tab: "calendar", ...over })}`;
  const totals = [...byDate.values()].flat();
  const loads = totals.filter((i) => i.kind === "load").length;
  const selected = day ? (byDate.get(day) ?? []) : [];

  const chip = (it: Item, key: string) => (
    <Link
      key={key}
      href={`/admin/comenzi/${it.orderId}`}
      className="block truncate rounded-md px-1.5 py-0.5 text-[0.75rem] leading-snug hover:opacity-80"
      style={it.kind === "load" ? { background: "var(--tone-blue-bg)", color: "var(--tone-blue-fg)" } : { background: "var(--tone-green-bg)", color: "var(--tone-green-fg)" }}
      title={`${it.kind === "load" ? "Încărcare" : "Descărcare"} · ${it.number} · ${placeOf(it)}`}
    >
      {it.time ? `${it.time} ` : ""}
      {it.city || it.number}
    </Link>
  );

  const detailCols: Column<Item>[] = [
    { key: "kind", label: "Operațiune", render: (i) => <Badge tone={i.kind === "load" ? "blue" : "green"}>{i.kind === "load" ? "Încărcare" : "Descărcare"}</Badge> },
    { key: "time", label: "Ora", render: (i) => i.time ?? "—" },
    { key: "place", label: "Loc", render: (i) => placeOf(i) + (COUNTRIES[i.country] && i.country !== "RO" ? ` · ${COUNTRIES[i.country]}` : "") },
    {
      key: "order",
      label: "Comandă",
      render: (i) => (
        <Link href={`/admin/comenzi/${i.orderId}`} className="row-link">
          {i.number}
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Panel
        flush
        title={`${MONTHS[month]} ${year}`}
        subtitle={`${loads} încărcări · ${totals.length - loads} descărcări`}
        actions={
          <>
            <Link href={link({ month: prev, day: undefined })} className="a-btn a-btn-sm a-btn-icon" aria-label="Luna anterioară">
              <ChevronLeft size={15} />
            </Link>
            <Link href={link({ month: undefined, day: undefined })} className="a-btn a-btn-sm">
              Azi
            </Link>
            <Link href={link({ month: next, day: undefined })} className="a-btn a-btn-sm a-btn-icon" aria-label="Luna următoare">
              <ChevronRight size={15} />
            </Link>
          </>
        }
      >
        <div className="flex flex-wrap gap-4 border-b border-line px-5 py-2.5 text-[0.8125rem] text-ink-3">
          <span className="inline-flex items-center gap-2">
            <Badge tone="blue">Încărcare</Badge>
          </span>
          <span className="inline-flex items-center gap-2">
            <Badge tone="green">Descărcare</Badge>
          </span>
        </div>

        {/* md+: month grid */}
        <div className="hidden md:block">
          <div className="grid grid-cols-7 border-b border-line text-center text-[0.75rem] font-medium text-ink-3">
            {DAYS.map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((d, i) => {
              const date = d ? iso(year, month, d) : "";
              const items = d ? (byDate.get(date) ?? []) : [];
              const isToday = date === todayIso;
              const isSel = date === day;
              return (
                <div key={i} className={`min-h-[104px] border-b border-r border-line p-1.5 ${d ? "" : "bg-[var(--tone-grey-bg)] opacity-50"}`} style={isSel ? { outline: "2px solid var(--a-brand-strong)", outlineOffset: "-2px" } : undefined}>
                  {d ? (
                    <>
                      <Link href={link({ day: date })} className={`mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[0.75rem] ${isToday ? "bg-[var(--a-brand-strong)] font-semibold text-[var(--tone-grey-bg)]" : "text-ink-2 hover:bg-[var(--a-hover)]"}`} aria-label={`Ziua ${d}`}>
                        {d}
                      </Link>
                      <div className="space-y-1">
                        {items.slice(0, 3).map((it, k) => chip(it, `${date}-${k}`))}
                        {items.length > 3 ? (
                          <Link href={link({ day: date })} className="block px-1 text-[0.75rem] text-ink-3 hover:text-ink">
                            + încă {items.length - 3}
                          </Link>
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* below md: agenda */}
        <div className="md:hidden">
          {byDate.size === 0 ? (
            <div className="p-5 text-[0.875rem] text-ink-3">Nicio încărcare sau descărcare în această lună.</div>
          ) : (
            <ul className="divide-y divide-[var(--color-line)]">
              {[...byDate.entries()]
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([date, items]) => (
                  <li key={date} className="px-4 py-3">
                    <p className={`mb-1.5 text-[0.8125rem] font-medium ${date === todayIso ? "text-[var(--tone-blue-fg)]" : "text-ink-2"}`}>
                      {DAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7]}, {fmtDate(date)}
                      {date === todayIso ? " · azi" : ""}
                    </p>
                    <div className="space-y-1">{items.map((it, k) => chip(it, `${date}-${k}`))}</div>
                  </li>
                ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel flush title={day ? `Ziua de ${fmtDate(day)}` : "Alege o zi"} subtitle={day ? `${selected.length} operațiuni` : "Apasă pe o zi din calendar ca să vezi lista."}>
        {day ? <DataTable columns={detailCols} rows={selected} rowKey={(i) => `${i.orderId}-${i.kind}-${i.time ?? ""}-${i.city}`} empty={<EmptyState title="Nicio încărcare sau descărcare în această zi" />} /> : null}
      </Panel>
    </div>
  );
}

/* ───────────────────────── Fleet planner ───────────────────────── */

type Row = { vehicle: TmsRecord<VehicleData>; order?: TmsRecord<OrderData>; stop?: Stop; date?: string };

function FleetTab({ orders, vehicles, todayIso }: { orders: TmsRecord<OrderData>[]; vehicles: TmsRecord<VehicleData>[]; todayIso: string }) {
  const active = vehicles.filter((v) => v.data.status === "active").sort((a, b) => a.data.plate.localeCompare(b.data.plate));
  const rows: Row[] = active.map((v) => {
    const plate = normPlate(v.data.plate);
    let best: Row = { vehicle: v };
    for (const o of orders) {
      const veh = o.data.vehicle;
      if (!veh || (veh.vehicleId !== v.id && !(plate && (normPlate(veh.plate) === plate || normPlate(veh.trailerPlate) === plate)))) continue;
      const unloads = (o.data.stops ?? []).filter((s) => s.kind === "unload" && s.date);
      const stop = unloads.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
      const date = stop?.date ?? o.data.unloadedAt?.slice(0, 10) ?? o.data.date;
      if (!best.order || (date ?? "") > (best.date ?? "")) best = { vehicle: v, order: o, stop, date };
    }
    return best;
  });
  const columns: Column<Row>[] = [
    {
      key: "plate",
      label: "Vehicul",
      render: (r) => (
        <span>
          <Link href={`/admin/flota/${r.vehicle.id}`} className="row-link tabular">
            {r.vehicle.data.plate}
          </Link>
          <span className="muted"> · {r.vehicle.data.make}</span>
        </span>
      ),
    },
    { key: "owner", label: "Proprietar", hideBelow: "lg", render: (r) => <span className="muted">{r.vehicle.data.ownerName ?? "—"}</span> },
    {
      key: "order",
      label: "Ultima comandă",
      render: (r) =>
        r.order ? (
          <Link href={`/admin/comenzi/${r.order.id}`} className="row-link">
            {r.order.number ?? r.order.title ?? "Comandă"}
          </Link>
        ) : (
          <span className="muted">Fără comenzi</span>
        ),
    },
    { key: "status", label: "Status", hideBelow: "md", render: (r) => (r.order ? <StatusBadge kind="order" status={r.order.status} /> : null) },
    { key: "unload", label: "Ultima descărcare", hideBelow: "md", render: (r) => (r.order ? `${r.stop ? placeOf(r.stop) : "—"} · ${fmtDate(r.date)}` : "—") },
    {
      key: "avail",
      label: "Disponibilitate",
      render: (r) => {
        if (!r.order || !r.date) return <Badge tone="green">Disponibil</Badge>;
        const place = r.stop ? placeOf(r.stop) : "locul ultimei descărcări";
        const busy = r.date > todayIso && !DONE_STATES.includes(r.order.status ?? "");
        return (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={busy ? "amber" : "green"}>{busy ? "Ocupat" : "Disponibil"}</Badge>
            <span className="text-[0.8125rem] text-ink-2">
              Disponibil din {fmtDate(r.date)} în {place}
            </span>
          </span>
        );
      },
    },
  ];
  return (
    <Panel flush title="Planificator flotă" subtitle="Vehiculele active, cu ultima lor comandă (după data descărcării).">
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.vehicle.id} empty={<EmptyState title="Niciun vehicul activ" text="Adaugă vehicule în Flotă ca să le vezi aici." action={<Link href="/admin/flota/noua" className="a-btn a-btn-primary">Adaugă vehicul</Link>} />} />
    </Panel>
  );
}
