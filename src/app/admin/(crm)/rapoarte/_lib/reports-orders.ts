import { COUNTRIES, ORDER_STATUS, TRANSPORT_TYPES, routeLabel, type CarrierData, type ClientData, type OrderData, type OrderStatus } from "@/lib/tms/kinds";
import { fmtInt, fmtNum } from "@/lib/tms/format";
import type { TmsStore } from "@/lib/tms/types";
import { addYearsIso, monthLabel, nameMap, selectOrders, sumFin, type Cell, type Fin, type Params, type Rates, type ReportOut, type OrderRow } from "./core";

export type Ctx = { store: TmsStore; p: Params; today: string; rates: Rates };

const money = (n: number) => fmtNum(n);
const note = (rows: OrderRow[], cur: string) => {
  const missing = rows.filter((r) => !r.fin).length;
  return missing ? [`${missing} comenzi cu monede diferite nu au putut fi convertite în ${cur} (curs BNR indisponibil) și nu sunt incluse în totaluri.`] : [];
};
const live = (rows: OrderRow[]) => rows.filter((r) => r.d.client && r.rec.status !== "cancelled");
const withFin = (rows: OrderRow[]) => rows.filter((r): r is OrderRow & { fin: Fin } => r.fin !== null);
const link = (text: string, href: string): Cell => ({ text, href });
const vatNote = (p: Params) => `Sume ${p.vat === "gross" ? "cu TVA (brut)" : "fără TVA (net)"}, exprimate în ${p.cur} la cursul BNR curent. Comenzile anulate nu intră în totaluri.`;

type Group = { name: string; href?: string; n: number; fins: Fin[] };
function groupBy(rows: OrderRow[], key: (r: OrderRow) => { id: string; name: string; href?: string }) {
  const m = new Map<string, Group>();
  for (const r of rows) {
    const k = key(r);
    const g = m.get(k.id) ?? { name: k.name, href: k.href, n: 0, fins: [] };
    g.n += 1;
    if (r.fin) g.fins.push(r.fin);
    m.set(k.id, g);
  }
  return [...m.values()].map((g) => ({ ...g, sum: sumFin(g.fins) })).sort((a, b) => b.sum.revenue - a.sum.revenue || b.n - a.n);
}

export async function activitate({ store, p, rates }: Ctx): Promise<ReportOut> {
  const [orders, clients, carriers] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client"), store.all<CarrierData>("carrier")]);
  const cn = nameMap(clients);
  const rn = nameMap(carriers);
  const rows = selectOrders(orders, p, rates);
  const prev = selectOrders(orders, { ...p, from: addYearsIso(p.from, -1), to: addYearsIso(p.to, -1) }, rates);
  const countBy = (rs: OrderRow[]) => {
    const c: Record<string, number> = {};
    for (const r of rs) c[r.rec.status ?? "pending"] = (c[r.rec.status ?? "pending"] ?? 0) + 1;
    return c;
  };
  const now = countBy(rows);
  const before = countBy(prev);
  const statusRows: Cell[][] = (Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => {
    const a = now[s] ?? 0;
    const b = before[s] ?? 0;
    return [ORDER_STATUS[s], a, b, a - b];
  });

  const act = live(rows);
  const ok = withFin(act);
  const total = sumFin(ok.map((r) => r.fin));

  const cName = (r: OrderRow) => cn.get(r.d.clientId ?? r.d.client.partnerId ?? "") ?? "—";
  const rName = (r: OrderRow) => (r.d.transportType === "road_own_fleet" ? "Flotă proprie" : rn.get(r.d.carrierId ?? r.d.carrier.partnerId ?? "") ?? "—");

  const orderRows: Cell[][] = rows.map((r) => {
    const route = r.d.stops.length ? routeLabel(r.d.stops) : { from: r.d.route?.from ?? "—", to: r.d.route?.to ?? "—" };
    return [
      TRANSPORT_TYPES[r.d.transportType].replace("Rutier - ", ""),
      link(r.rec.number ?? "—", `/admin/comenzi/${r.rec.id}`),
      r.date,
      `${route.from} → ${route.to}`,
      cName(r),
      r.fin?.revenue ?? null,
      rName(r),
      r.fin?.cost ?? null,
      r.fin?.margin ?? null,
      r.fin?.pct ?? null,
      { text: ORDER_STATUS[(r.rec.status as OrderStatus) ?? "pending"] ?? r.rec.status ?? "—" },
    ];
  });

  const cGroups = groupBy(act, (r) => ({ id: r.d.clientId ?? r.d.client.partnerId ?? "?", name: cName(r), href: r.d.clientId ?? r.d.client.partnerId ? `/admin/clienti/${r.d.clientId ?? r.d.client.partnerId}` : undefined }));
  const rGroups = groupBy(act, (r) => ({ id: r.d.transportType === "road_own_fleet" ? "own" : r.d.carrierId ?? r.d.carrier.partnerId ?? "?", name: rName(r), href: r.d.carrierId ? `/admin/transportatori/${r.d.carrierId}` : undefined }));
  const sumCols = (name: string) => [
    { label: name },
    { label: "Comenzi", kind: "int" as const },
    { label: `Venit (${p.cur})`, kind: "money" as const },
    { label: `Cost (${p.cur})`, kind: "money" as const },
    { label: `Marjă (${p.cur})`, kind: "money" as const, signed: true },
    { label: "Profit %", kind: "pct" as const, signed: true },
  ];
  const sumRows = (gs: typeof cGroups): Cell[][] => gs.map((g) => [g.href ? link(g.name, g.href) : g.name, g.n, g.sum.revenue, g.sum.cost, g.sum.margin, g.sum.pct]);

  return {
    options: { clients: clients.map((c) => [c.id, c.data.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro")), carriers: carriers.map((c) => [c.id, c.data.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro")) },
    kpis: [
      { label: "Comenzi în perioadă", value: fmtInt(rows.length), hint: `anul trecut: ${fmtInt(prev.length)}`, tone: "blue" },
      { label: `Venit (${p.cur})`, value: money(total.revenue), tone: "teal" },
      { label: `Cost (${p.cur})`, value: money(total.cost), tone: "amber" },
      { label: `Marjă (${p.cur})`, value: money(total.margin), hint: `${fmtNum(total.pct, 1)}% profit`, tone: total.margin < 0 ? "red" : "green" },
    ],
    notes: [vatNote(p), ...note(act, p.cur)],
    tables: [
      { title: "Comenzi pe status", subtitle: "Comparație cu aceeași perioadă a anului trecut.", cols: [{ label: "Status" }, { label: "Perioadă", kind: "int" }, { label: "Anul trecut", kind: "int" }, { label: "Diferență", kind: "int", signed: true }], rows: statusRows, foot: ["Total", rows.length, prev.length, rows.length - prev.length] },
      {
        title: "Comenzi",
        cols: [
          { label: "Tip transport", hideBelow: "lg" },
          { label: "Nr." },
          { label: "Dată", kind: "date" },
          { label: "Rută", hideBelow: "md" },
          { label: "Client" },
          { label: `Venit (${p.cur})`, kind: "money" },
          { label: "Transportator", hideBelow: "md" },
          { label: `Cost (${p.cur})`, kind: "money", hideBelow: "sm" },
          { label: `Marjă (${p.cur})`, kind: "money", signed: true },
          { label: "Profit %", kind: "pct", signed: true, hideBelow: "sm" },
          { label: "Status", hideBelow: "lg" },
        ],
        rows: orderRows,
        foot: ["Total", "", "", "", "", total.revenue, "", total.cost, total.margin, total.pct, ""],
        empty: "Nu există comenzi în perioada și cu filtrele alese.",
      },
      { title: "Sumar pe client", cols: sumCols("Client"), rows: sumRows(cGroups), empty: "Nicio comandă." },
      { title: "Sumar pe transportator", cols: sumCols("Transportator"), rows: sumRows(rGroups), empty: "Nicio comandă." },
    ],
  };
}

export async function utilizatori({ store, p, rates }: Ctx): Promise<ReportOut> {
  const orders = await store.all<OrderData>("order");
  const all = selectOrders(orders, { ...p, user: "" }, rates);
  const users = [...new Set(all.map((r) => r.d.forwarderName ?? "").filter(Boolean))].sort((a, b) => a.localeCompare(b, "ro"));
  const rows = live(p.user ? all.filter((r) => (r.d.forwarderName ?? "") === p.user) : all);
  const groups = groupBy(rows, (r) => ({ id: r.d.forwarderName ?? "—", name: r.d.forwarderName ?? "(fără utilizator)" }));
  const ok = withFin(rows);
  const total = sumFin(ok.map((r) => r.fin));
  return {
    options: { users: users.map((u) => [u, u] as [string, string]) },
    kpis: [
      { label: "Utilizatori activi", value: fmtInt(groups.length), tone: "violet" },
      { label: "Curse", value: fmtInt(rows.length), tone: "blue" },
      { label: `Profit (${p.cur})`, value: money(total.margin), hint: `${fmtNum(total.pct, 1)}% din venit`, tone: total.margin < 0 ? "red" : "green" },
    ],
    notes: [vatNote(p), ...note(rows, p.cur)],
    tables: [
      {
        title: "Performanță per utilizator",
        cols: [{ label: "#", kind: "int" }, { label: "Utilizator" }, { label: "Nr. curse", kind: "int" }, { label: `Venit (${p.cur})`, kind: "money" }, { label: `Cost (${p.cur})`, kind: "money" }, { label: `Profit (${p.cur})`, kind: "money", signed: true }, { label: "Profit %", kind: "pct", signed: true }],
        rows: groups.map((g, i) => [i + 1, g.name, g.n, g.sum.revenue, g.sum.cost, g.sum.margin, g.sum.pct]),
        foot: ["", "Total", rows.length, total.revenue, total.cost, total.margin, total.pct],
        empty: "Nicio cursă în perioada aleasă.",
      },
    ],
  };
}

export async function profitabilitate({ store, p, rates }: Ctx): Promise<ReportOut> {
  const [orders, clients] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client")]);
  const cn = nameMap(clients);
  const rows = live(selectOrders(orders, p, rates));
  const byMonth = new Map<string, OrderRow[]>();
  for (const r of rows) byMonth.set(r.date.slice(0, 7), [...(byMonth.get(r.date.slice(0, 7)) ?? []), r]);
  const months = [...byMonth.keys()].sort();
  const monthRows: Cell[][] = months.map((m) => {
    const rs = byMonth.get(m) ?? [];
    const s = sumFin(withFin(rs).map((r) => r.fin));
    return [{ text: monthLabel(m, true), csv: m }, rs.length, s.revenue, s.cost, s.margin, s.pct];
  });
  const total = sumFin(withFin(rows).map((r) => r.fin));
  const cGroups = groupBy(rows, (r) => ({ id: r.d.clientId ?? r.d.client.partnerId ?? "?", name: cn.get(r.d.clientId ?? r.d.client.partnerId ?? "") ?? "—", href: r.d.clientId ?? r.d.client.partnerId ? `/admin/clienti/${r.d.clientId ?? r.d.client.partnerId}` : undefined }));
  const cols = (first: string) => [{ label: first }, { label: "Comenzi", kind: "int" as const }, { label: `Venit (${p.cur})`, kind: "money" as const }, { label: `Cost (${p.cur})`, kind: "money" as const }, { label: `Marjă (${p.cur})`, kind: "money" as const, signed: true }, { label: "Marjă %", kind: "pct" as const, signed: true }];
  return {
    kpis: [
      { label: `Venit (${p.cur})`, value: money(total.revenue), tone: "teal" },
      { label: `Marjă (${p.cur})`, value: money(total.margin), tone: total.margin < 0 ? "red" : "green" },
      { label: "Marjă %", value: `${fmtNum(total.pct, 1)}%`, tone: "blue" },
    ],
    notes: [vatNote(p), ...note(rows, p.cur)],
    tables: [
      { title: "Pe lună", cols: cols("Luna"), rows: monthRows, foot: ["Total", rows.length, total.revenue, total.cost, total.margin, total.pct], empty: "Nicio comandă în perioadă." },
      { title: "Pe client", cols: cols("Client"), rows: cGroups.map((g): Cell[] => [g.href ? link(g.name, g.href) : g.name, g.n, g.sum.revenue, g.sum.cost, g.sum.margin, g.sum.pct]), empty: "Nicio comandă în perioadă." },
    ],
  };
}

export async function tari({ store, p, rates }: Ctx): Promise<ReportOut> {
  const orders = await store.all<OrderData>("order");
  const rows = live(selectOrders(orders, p, rates));
  const m = new Map<string, { load: number; unload: number }>();
  for (const r of rows) {
    for (const s of r.d.stops) {
      const c = (s.country || "—").toUpperCase();
      const e = m.get(c) ?? { load: 0, unload: 0 };
      if (s.kind === "load") e.load += 1;
      else e.unload += 1;
      m.set(c, e);
    }
  }
  const list = [...m.entries()].map(([c, v]) => ({ c, ...v, total: v.load + v.unload })).sort((a, b) => b.total - a.total);
  const tl = list.reduce((s, x) => s + x.load, 0);
  const tu = list.reduce((s, x) => s + x.unload, 0);
  return {
    kpis: [
      { label: "Țări", value: fmtInt(list.length), tone: "blue" },
      { label: "Încărcări", value: fmtInt(tl), tone: "teal" },
      { label: "Descărcări", value: fmtInt(tu), tone: "violet" },
    ],
    notes: ["Se numără fiecare punct de încărcare / descărcare din comenzile neanulate din perioadă."],
    tables: [
      {
        title: "Țări frecventate",
        cols: [{ label: "Țara" }, { label: "Cod" }, { label: "Încărcări", kind: "int" }, { label: "Descărcări", kind: "int" }, { label: "Total", kind: "int" }],
        rows: list.map((x) => [COUNTRIES[x.c] ?? x.c, x.c, x.load, x.unload, x.total]),
        foot: ["Total", "", tl, tu, tl + tu],
        empty: "Nicio comandă cu puncte de încărcare / descărcare în perioadă.",
      },
    ],
  };
}

