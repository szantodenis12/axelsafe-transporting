import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, CalendarDays, CheckCircle2, Inbox, Plus, Receipt, Timer, Truck, Wallet } from "lucide-react";
import { Badge, DataTable, EmptyState, Kpi, PageHeader, Panel, qs, type Column } from "@/components/admin/kit";
import { leadStats } from "@/lib/admin/data";
import { computeAlerts, ALERT_TABS, type Alert, type AlertTab } from "@/lib/tms/alerts";
import { fmtAgo, fmtByCurrency, fmtDate, fmtInt, fmtMoney, fmtNum } from "@/lib/tms/format";
import { CURRENCIES, round2, type CarrierData, type Currency, type OrderData, type OrderStatus, type RouteData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsEvent, TmsKind } from "@/lib/tms/types";
import { LEAD_TYPES } from "@/lib/leads/schema";
import { nowMs } from "@/lib/tms/order-map";
import { LiveMap } from "./_dashboard/LiveMap";
import { TodayTrucks } from "./_dashboard/TodayTrucks";
import { buildLiveOrders, buildTruckRows } from "./_dashboard/live";
import { addDaysIso, addMonths, curOrder, diffDays, isOpen, isOverdue, loadDocs, loadRates, monthLabel, orderIn, remainingByCur, sumFin, todayIso, weekEnd, type Doc, type Fin } from "./rapoarte/_lib/core";
import { MonthlyChart, type MonthPoint } from "./_dashboard/MonthlyChart";

export const metadata: Metadata = { title: "Panou control" };

type SP = Promise<Record<string, string | string[] | undefined>>;

const KIND_PATH: Partial<Record<TmsKind, string>> = {
  order: "/admin/comenzi",
  quote: "/admin/cotatii",
  invoice: "/admin/facturi",
  carrier_invoice: "/admin/facturi-transportatori",
  vendor_invoice: "/admin/facturi-furnizori",
  client: "/admin/clienti",
  carrier: "/admin/transportatori",
  vendor: "/admin/furnizori",
  location: "/admin/locatii",
  vehicle: "/admin/flota",
  driver: "/admin/angajati",
  expense: "/admin/cheltuieli",
  incident: "/admin/incidente",
  task: "/admin/taskuri",
  cmr: "/admin/cmr",
};
const KIND_LABEL: Partial<Record<TmsKind, string>> = {
  order: "comanda",
  quote: "cotația",
  invoice: "factura",
  carrier_invoice: "factura transportatorului",
  vendor_invoice: "factura furnizorului",
  client: "clientul",
  carrier: "transportatorul",
  vendor: "furnizorul",
  location: "locația",
  vehicle: "vehiculul",
  driver: "angajatul",
  expense: "cheltuiala",
  incident: "incidentul",
  task: "task-ul",
  cmr: "CMR-ul",
  payment: "plata",
};
const ACTION: Record<string, string> = { created: "a creat", updated: "a modificat", status: "a schimbat statusul pentru", note: "a adăugat o notă la", file: "a încărcat un document la", document: "a generat un document pentru", deleted: "a arhivat", restored: "a restaurat", payment: "a înregistrat o plată la" };
const ACTIVE: OrderStatus[] = ["pending", "in_progress", "loaded", "unloaded", "docs_pending"];

function greeting() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Bucharest" }));
  return h < 5 ? "Noapte bună" : h < 12 ? "Bună dimineața" : h < 18 ? "Bună ziua" : "Bună seara";
}

/** Stacked bar per currency: overdue part in red, the rest in the tone colour. */
function OpenBars({ open, today, tone, empty }: { open: Doc[]; today: string; tone: "blue" | "amber"; empty: string }) {
  const cur = [...new Set(open.map((d) => d.currency))].sort(curOrder);
  if (!cur.length)
    return (
      <p className="flex items-center gap-2 text-[0.9375rem] text-ink-3">
        <CheckCircle2 size={16} aria-hidden style={{ color: "var(--tone-green-solid)" }} /> {empty}
      </p>
    );
  return (
    <ul className="space-y-5">
      {cur.map((c) => {
        const items = open.filter((d) => d.currency === c);
        const total = round2(items.reduce((s, d) => s + d.remaining, 0));
        const over = round2(items.filter((d) => isOverdue(d, today)).reduce((s, d) => s + d.remaining, 0));
        const pct = total > 0 ? (over / total) * 100 : 0;
        return (
          <li key={c}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[0.875rem] text-ink-2">
                {c} <span className="text-ink-3">· {items.length} {items.length === 1 ? "factură" : "facturi"}</span>
              </span>
              <span className="tabular text-[1.0625rem] font-medium text-ink">{fmtMoney(total, c)}</span>
            </div>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-[var(--tone-grey-bg)]" role="img" aria-label={`${fmtNum(pct, 0)}% depășit`}>
              <div style={{ width: `${100 - pct}%`, background: `var(--tone-${tone}-solid)` }} />
              <div style={{ width: `${pct}%`, background: "var(--tone-red-solid)" }} />
            </div>
            <p className="mt-1.5 text-[0.8125rem] text-ink-3">
              {over > 0 ? (
                <>
                  din care <span style={{ color: "var(--tone-red-fg)" }}>{fmtMoney(over, c)}</span> depășit
                </>
              ) : (
                "nimic depășit"
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function DueTable({ docs, today, href, emptyText }: { docs: Doc[]; today: string; href: string; emptyText: string }) {
  const columns: Column<Doc>[] = [
    {
      key: "n",
      label: "Serie/Nr.",
      render: (d) => (
        <Link href={d.href} className="row-link">
          {d.number}
        </Link>
      ),
    },
    { key: "p", label: "Partener", render: (d) => <span className="block max-w-[180px] truncate">{d.partnerName}</span> },
    {
      key: "d",
      label: "Scadență",
      render: (d) => (
        <span className="whitespace-nowrap">
          {fmtDate(d.dueDate)}{" "}
          {diffDays(today, d.dueDate) === 0 ? (
            <Badge tone="amber" plain>
              azi
            </Badge>
          ) : null}
        </span>
      ),
    },
    { key: "s", label: "Sumă", num: true, render: (d) => <span className="tabular whitespace-nowrap">{fmtMoney(d.remaining, d.currency)}</span> },
  ];
  const shown = docs.slice(0, 8);
  return (
    <>
      <DataTable columns={columns} rows={shown} rowKey={(d) => d.id} empty={<EmptyState icon={CheckCircle2} title={emptyText} />} />
      {docs.length > shown.length ? (
        <Link href={href} className="block border-t border-line px-5 py-3 text-[0.8125rem] text-ink-2 hover:text-ink">
          Încă {docs.length - shown.length} · vezi toate →
        </Link>
      ) : null}
    </>
  );
}

const eventHref = (e: TmsEvent) => {
  const base = KIND_PATH[e.kind];
  return base ? `${base}/${e.recordId}` : null;
};

const upcomingLabel = (upcoming: boolean, today: string) => (upcoming ? "Următoarele 3 zile" : `Ce face fiecare camion · ${fmtDate(today)}`);

export default async function DashboardPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store, user } = await tms();
  const today = todayIso();
  const ym = today.slice(0, 7);
  const rawCur = Array.isArray(sp.cur) ? sp.cur[0] : sp.cur;
  const cur: Currency = (CURRENCIES as readonly string[]).includes(rawCur ?? "") ? (rawCur as Currency) : "EUR";

  const [orders, docs, alerts, clients, carriers, events, rates, leads, carrierRecs, routeRecs] = await Promise.all([
    store.all<OrderData>("order"),
    loadDocs(store),
    computeAlerts(store),
    store.list("client", { limit: 1 }),
    store.list("carrier", { limit: 1 }),
    store.recentEvents(12),
    loadRates(),
    leadStats().catch(() => null),
    store.all<CarrierData>("carrier"),
    store.all<RouteData>("route"),
  ]);

  /* Live map + today on trucks */
  const carrierNames = new Map(carrierRecs.map((c) => [c.id, c.data.name]));
  const now = nowMs();
  const liveOrders = buildLiveOrders(orders, new Map(routeRecs.map((r) => [r.id, r.data])), carrierNames, now);
  const truckToday = buildTruckRows(orders, carrierNames, today, addDaysIso, now, new Map(routeRecs.map((r) => [r.id, r.data])));

  /* KPIs */
  const live = orders.filter((o) => o.status !== "cancelled");
  const active = orders.filter((o) => ACTIVE.includes((o.status ?? "pending") as OrderStatus));
  const thisMonth = live.filter((o) => o.data.date.startsWith(ym));
  const openIn = docs.invoices.filter(isOpen);
  const overdueIn = openIn.filter((d) => isOverdue(d, today));
  const openCar = docs.carrier.filter(isOpen);
  const openPay = [...docs.carrier, ...docs.vendor].filter(isOpen);
  const overdueAlerts = alerts.filter((a) => a.level === "overdue").length;

  /* Monthly report: per client currency (carrier cost converted with BNR) + 6 months chart in `cur` */
  const perCur = new Map<Currency, Fin[]>();
  const unconverted: typeof orders = [];
  for (const o of thisMonth) {
    const f = orderIn(o.data, rates, o.data.client.currency);
    if (!f) unconverted.push(o);
    else perCur.set(f.currency, [...(perCur.get(f.currency) ?? []), f]);
  }
  const monthRows = [...perCur.entries()].sort((a, b) => curOrder(a[0], b[0])).map(([c, fs]) => ({ c, n: fs.length, ...sumFin(fs) }));

  const months = Array.from({ length: 6 }, (_, i) => addMonths(ym, i - 5));
  const chart: MonthPoint[] = months.map((m) => ({ label: monthLabel(m).replace(/\s?\d{4}$/, "").replace(".", ""), revenue: 0, cost: 0 }));
  let chartSkipped = 0;
  for (const o of live) {
    const i = months.indexOf(o.data.date.slice(0, 7));
    if (i < 0) continue;
    const f = orderIn(o.data, rates, cur);
    if (!f) {
      chartSkipped += 1;
      continue;
    }
    chart[i].revenue = round2(chart[i].revenue + f.revenue);
    chart[i].cost = round2(chart[i].cost + f.cost);
  }

  /* This week */
  const we = weekEnd(today);
  const dueIn = openIn.filter((d) => d.dueDate >= today && d.dueDate <= we).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const dueOut = openPay.filter((d) => d.dueDate >= today && d.dueDate <= we).sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  /* Alerts */
  const byTab = new Map<AlertTab, Alert[]>();
  for (const a of alerts) byTab.set(a.tab, [...(byTab.get(a.tab) ?? []), a]);

  /* Leads */
  const leadNew = leads ? LEAD_TYPES.reduce((n, t) => n + (leads.byType[t].byStatus.new ?? 0), 0) : 0;
  const longDate = new Date().toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Bucharest" });

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(" ")[0]}`}
        subtitle={<span className="first-letter:uppercase">{longDate}</span>}
        actions={
          <>
            <Link href="/admin/comenzi/noua" className="a-btn a-btn-primary">
              <Plus size={15} aria-hidden /> Comandă nouă
            </Link>
            <Link href="/admin/cotatii/noua" className="a-btn">
              <Plus size={15} aria-hidden /> Cotație nouă
            </Link>
            <Link href="/admin/facturi/noua" className="a-btn">
              <Plus size={15} aria-hidden /> Factură nouă
            </Link>
            <Link href="/admin/clienti/noua" className="a-btn">
              <Plus size={15} aria-hidden /> Client nou
            </Link>
          </>
        }
      />

      <section aria-label="Indicatori" className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Truck} tone="blue" label="Comenzi active" value={fmtInt(active.length)} hint="în așteptare … documente în așteptare" href="/admin/comenzi" />
        <Kpi icon={CalendarDays} tone="violet" label="Comenzi luna aceasta" value={fmtInt(thisMonth.length)} hint={monthLabel(ym, true)} href="/admin/comenzi" />
        <Kpi icon={Wallet} tone="green" label="Facturi de încasat" value={fmtInt(openIn.length)} hint={openIn.length ? fmtByCurrency(remainingByCur(openIn)) : "nimic de încasat"} href="/admin/facturi" />
        <Kpi icon={Timer} tone={overdueIn.length ? "red" : "grey"} label="Facturi depășite" value={fmtInt(overdueIn.length)} hint={overdueIn.length ? fmtByCurrency(remainingByCur(overdueIn)) : "nicio restanță"} href="/admin/rapoarte/facturi-intarziate" />
        <Kpi icon={Receipt} tone="amber" label="Facturi transportatori de plătit" value={fmtInt(openCar.length)} hint={openCar.length ? fmtByCurrency(remainingByCur(openCar)) : "nimic de plătit"} href="/admin/facturi-transportatori" />
        <Kpi icon={Building2} tone="teal" label="Clienți" value={fmtInt(clients.total)} href="/admin/clienti" />
        <Kpi icon={Truck} tone="blue" label="Transportatori" value={fmtInt(carriers.total)} href="/admin/transportatori" />
        <Kpi icon={AlertTriangle} tone={overdueAlerts ? "red" : alerts.length ? "amber" : "green"} label="Alerte" value={fmtInt(alerts.length)} hint={overdueAlerts ? `${overdueAlerts} depășite` : alerts.length ? "de urmărit" : "totul la zi"} href="/admin/alerte" />
      </section>

      <Panel
        className="mb-6"
        title="Curse în desfășurare"
        subtitle={`${liveOrders.length} ${liveOrders.length === 1 ? "cursă" : "curse"} pe hartă`}
        actions={
          <Link href="/admin/comenzi" className="text-[0.8125rem] text-ink-2 hover:text-ink">
            Toate comenzile →
          </Link>
        }
      >
        {liveOrders.length ? <LiveMap orders={liveOrders} /> : <EmptyState icon={Truck} title="Nicio cursă în desfășurare" text="Comenzile active cu coordonate GPS la opriri apar aici." />}
      </Panel>

      <Panel className="mb-6" title="Azi pe camion" subtitle={upcomingLabel(truckToday.upcoming, today)} flush>
        <TodayTrucks rows={truckToday.rows} upcoming={truckToday.upcoming} />
      </Panel>

      <div className="mb-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Raport lunar (comenzi)"
          subtitle={`${monthLabel(ym, true)} · venit, cost și marjă`}
          actions={
            <div className="flex items-center gap-1" role="group" aria-label="Moneda graficului">
              {(["EUR", "RON", "USD", "GBP"] as const).map((c) => (
                <Link key={c} href={`/admin${qs({}, { cur: c === "EUR" ? undefined : c })}`} className={`a-chip ${c === cur ? "!border-[var(--a-brand-strong)] !text-ink" : "opacity-70"}`} aria-current={c === cur ? "true" : undefined} scroll={false}>
                  {c}
                </Link>
              ))}
            </div>
          }
        >
          <MonthlyChart data={chart} currency={cur} />
          {chartSkipped ? <p className="mt-2 text-[0.8125rem] text-ink-3">{chartSkipped} comenzi nu au putut fi convertite în {cur} (curs BNR indisponibil) și lipsesc din grafic.</p> : null}
          <div className="mt-5 border-t border-line pt-4">
            {monthRows.length ? (
              <div className="a-table-wrap">
                <table className="a-table">
                  <thead>
                    <tr>
                      <th>Monedă</th>
                      <th className="num">Comenzi</th>
                      <th className="num">Venit</th>
                      <th className="num">Cost</th>
                      <th className="num">Marjă</th>
                      <th className="num">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthRows.map((r) => (
                      <tr key={r.c}>
                        <td>{r.c}</td>
                        <td className="num">{r.n}</td>
                        <td className="num">{fmtNum(r.revenue)}</td>
                        <td className="num">{fmtNum(r.cost)}</td>
                        <td className="num" style={r.margin < 0 ? { color: "var(--tone-red-fg)" } : undefined}>
                          {fmtNum(r.margin)}
                        </td>
                        <td className="num">{fmtNum(r.pct, 1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-[0.875rem] text-ink-3">Nicio comandă în luna aceasta.</p>
            )}
            {unconverted.length ? (
              <p className="mt-3 text-[0.8125rem] text-ink-3">
                Separat: {unconverted.length} {unconverted.length === 1 ? "comandă" : "comenzi"} cu monede diferite pentru client și transportator, fără curs BNR disponibil ({unconverted.slice(0, 4).map((o) => o.number ?? "—").join(", ")}
                {unconverted.length > 4 ? "…" : ""}).
              </p>
            ) : null}
            <Link href="/admin/rapoarte/activitate" className="mt-3 inline-flex items-center gap-1.5 text-[0.8125rem] text-ink-2 hover:text-ink">
              Raport complet de activitate <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
        </Panel>

        <Panel
          title="Centru de alerte"
          subtitle={alerts.length ? `${alerts.length} active${overdueAlerts ? `, ${overdueAlerts} depășite` : ""}` : undefined}
          actions={
            <Link href="/admin/alerte" className="text-[0.8125rem] text-ink-2 hover:text-ink">
              Toate →
            </Link>
          }
        >
          {alerts.length ? (
            <>
              <ul className="mb-4 flex flex-wrap gap-2">
                {(Object.keys(ALERT_TABS) as AlertTab[])
                  .filter((t) => byTab.has(t))
                  .map((t) => (
                    <li key={t}>
                      <Link href={`/admin/alerte?tab=${t}`} className="a-chip">
                        {ALERT_TABS[t]} <span className="tabular font-mono text-[0.75rem] text-ink-3">{byTab.get(t)?.length}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
              <ul className="divide-y divide-line">
                {alerts.slice(0, 6).map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="flex items-start justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block truncate text-[0.875rem] text-ink">{a.title}</span>
                        {a.detail ? <span className="block truncate text-[0.8125rem] text-ink-3">{a.detail}</span> : null}
                      </span>
                      <Badge tone={a.level === "overdue" ? "red" : "amber"}>{a.days < 0 ? `${-a.days} z întârziere` : a.days === 0 ? "azi" : `în ${a.days} z`}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState icon={CheckCircle2} title="Nicio alertă" text="Facturile, flota și documentele partenerilor sunt la zi." />
          )}
        </Panel>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Facturi neîncasate – clienți"
          subtitle="Sold pe monedă; roșu = depășit"
          actions={
            <Link href="/admin/rapoarte/solduri" className="text-[0.8125rem] text-ink-2 hover:text-ink">
              Solduri →
            </Link>
          }
        >
          <OpenBars open={openIn} today={today} tone="blue" empty="Nicio factură neîncasată." />
        </Panel>
        <Panel
          title="Facturi neplătite – transportatori / furnizori"
          subtitle="Sold pe monedă; roșu = depășit"
          actions={
            <Link href="/admin/rapoarte/solduri?tab=transportatori" className="text-[0.8125rem] text-ink-2 hover:text-ink">
              Solduri →
            </Link>
          }
        >
          <OpenBars open={openPay} today={today} tone="amber" empty="Nicio factură de plătit." />
        </Panel>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="De încasat săptămâna aceasta" subtitle={`până pe ${fmtDate(we)}`} flush>
          <DueTable docs={dueIn} today={today} href="/admin/rapoarte/de-incasat" emptyText="Nimic scadent săptămâna aceasta" />
        </Panel>
        <Panel title="De plătit săptămâna aceasta" subtitle={`până pe ${fmtDate(we)}`} flush>
          <DueTable docs={dueOut} today={today} href="/admin/rapoarte/de-platit" emptyText="Nimic de plătit săptămâna aceasta" />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel
          title="Cereri noi de pe site"
          subtitle="Cererile primite prin formularele site-ului"
          actions={
            <Link href="/admin/leads" className="text-[0.8125rem] text-ink-2 hover:text-ink">
              Toate cererile →
            </Link>
          }
        >
          {leads ? (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className="a-icon" data-tone={leadNew ? "amber" : "grey"}>
                  <Inbox size={19} strokeWidth={1.7} aria-hidden />
                </span>
                <div>
                  <p className="tabular text-[1.75rem] font-light leading-none text-ink">{leadNew}</p>
                  <p className="mt-1 text-[0.8125rem] text-ink-3">{leadNew === 1 ? "cerere nouă așteaptă răspuns" : "cereri noi așteaptă răspuns"}</p>
                </div>
                <Link href="/admin/leads?status=new" className="a-btn a-btn-sm ml-auto">
                  Deschide
                </Link>
              </div>
              <ul className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["quote", "Oferte"],
                    ["callback", "Apeluri"],
                    ["carrier", "Transportatori"],
                  ] as const
                ).map(([t, label]) => (
                  <li key={t}>
                    <Link href={`/admin/leads?type=${t}`} className="a-tile block p-3 text-center">
                      <p className="tabular text-[1.25rem] text-ink">{leads.byType[t].total}</p>
                      <p className="mt-0.5 truncate text-[0.75rem] text-ink-3">{label}</p>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="text-[0.8125rem] text-ink-3">{leads.total} cereri în total.</p>
            </div>
          ) : (
            <EmptyState icon={Inbox} title="Cererile nu sunt disponibile" text="Stocarea cererilor de pe site nu este configurată." />
          )}
        </Panel>

        <Panel title="Activitate recentă" flush>
          {events.length ? (
            <ul className="divide-y divide-line">
              {events.map((e) => {
                const href = eventHref(e);
                const what = KIND_LABEL[e.kind] ?? "o înregistrare";
                const inner = (
                  <>
                    <p className="text-[0.875rem] text-ink">
                      <span className="font-medium">{e.author ?? "Sistem"}</span>{" "}
                      <span className="text-ink-2">
                        {ACTION[e.action] ?? e.action} {what}
                      </span>
                    </p>
                    {e.message ? <p className="mt-0.5 truncate text-[0.8125rem] text-ink-3">{e.message}</p> : null}
                    <p className="mt-0.5 text-[0.75rem] text-ink-3" title={e.at}>
                      {fmtAgo(e.at)}
                    </p>
                  </>
                );
                return (
                  <li key={e.id}>
                    {href ? (
                      <Link href={href} className="block px-5 py-3 hover:bg-[var(--a-hover)]">
                        {inner}
                      </Link>
                    ) : (
                      <div className="px-5 py-3">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Nicio activitate încă" text="Aici apar ultimele modificări făcute de echipă." />
          )}
        </Panel>
      </div>
    </>
  );
}
