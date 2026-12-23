import { PAYMENT_METHODS, round2, type ExpenseData, type OrderData, type PaymentMethod, type VehicleData, type VendorInvoiceData, type Currency } from "@/lib/tms/kinds";
import { converterFromRates, vehicleCosts } from "@/lib/tms/costs";
import { fmtByCurrency, fmtInt, fmtMoney } from "@/lib/tms/format";
import { INVOICE_STATUS, CARRIER_INVOICE_STATUS } from "@/lib/tms/kinds";
import {
  addDaysIso,
  curOrder,
  diffDays,
  isOpen,
  isOverdue,
  loadDocs,
  monthEnd,
  monthLabel,
  remainingByCur,
  shortDate,
  sumCur,
  weekEnd,
  type Cell,
  type Doc,
  type Pay,
  type ReportOut,
  type ReportTable,
  type ReportKpi,
} from "./core";
import type { Ctx } from "./reports-orders";

const PARTNER_PATH: Record<string, string> = { invoice: "/admin/clienti", carrier_invoice: "/admin/transportatori", vendor_invoice: "/admin/furnizori" };
const partnerCell = (d: { kind: Doc["kind"]; partnerId: string; partnerName: string }): Cell => (d.partnerId ? { text: d.partnerName, href: `${PARTNER_PATH[d.kind]}/${d.partnerId}` } : d.partnerName);
const docCell = (d: Doc): Cell => ({ text: d.number, href: d.href });
const curKpis = (label: string, m: Record<string, number>, tone: ReportKpi["tone"]): ReportKpi[] => {
  const e = Object.entries(m).filter(([, v]) => v !== 0).sort((a, b) => curOrder(a[0], b[0]));
  return e.length ? e.map(([c, v]) => ({ label: `${label} (${c})`, value: fmtMoney(v), tone })) : [{ label, value: "0", tone }];
};
const statusText = (d: Doc) => {
  const labels: Record<string, string> = d.kind === "invoice" ? INVOICE_STATUS : CARRIER_INVOICE_STATUS;
  return labels[d.status] ?? d.status;
};

/* ───────── Sold parteneri ───────── */

export async function solduri({ store, p, today }: Ctx): Promise<ReportOut> {
  const set = await loadDocs(store);
  const tab = p.tab === "transportatori" || p.tab === "furnizori" ? p.tab : "clienti";
  const docs = (tab === "clienti" ? set.invoices : tab === "transportatori" ? set.carrier : set.vendor).filter(isOpen);
  type G = { d: Doc; n: number; rest: number; over: number; late: number[] };
  const m = new Map<string, G>();
  for (const d of docs) {
    const k = `${d.partnerId || d.partnerName}|${d.currency}`;
    const g = m.get(k) ?? { d, n: 0, rest: 0, over: 0, late: [] };
    g.n += 1;
    g.rest = round2(g.rest + d.remaining);
    if (isOverdue(d, today)) {
      g.over = round2(g.over + d.remaining);
      g.late.push(diffDays(d.dueDate, today));
    }
    m.set(k, g);
  }
  const list = [...m.values()].sort((a, b) => curOrder(a.d.currency, b.d.currency) || b.rest - a.rest);
  const label = tab === "clienti" ? "de încasat" : "de plătit";
  const over = remainingByCur(docs.filter((d) => isOverdue(d, today)));
  return {
    tabs: [{ key: "clienti", label: "Clienți" }, { key: "transportatori", label: "Transportatori" }, { key: "furnizori", label: "Furnizori" }],
    kpis: [...curKpis(`Sold ${label}`, remainingByCur(docs), "blue"), ...curKpis("Din care depășit", over, "red")],
    notes: ["Doar facturi neachitate (fără proforme și anulate). Sumele pe monede diferite nu se adună.", "Zile medii întârziere = media zilelor de la scadență, pentru facturile depășite."],
    tables: [
      {
        title: tab === "clienti" ? "Sold clienți" : tab === "transportatori" ? "Sold transportatori" : "Sold furnizori",
        cols: [{ label: "Partener" }, { label: "Monedă" }, { label: "Facturi", kind: "int" }, { label: `Sold ${label}`, kind: "money" }, { label: "Depășit", kind: "money", signed: true }, { label: "Zile medii întârziere", kind: "int", hideBelow: "sm" }],
        rows: list.map((g) => [partnerCell(g.d), g.d.currency, g.n, g.rest, g.over, g.late.length ? Math.round(g.late.reduce((s, x) => s + x, 0) / g.late.length) : null]),
        empty: "Nu există solduri deschise.",
      },
    ],
  };
}

/* ───────── Facturi emise ───────── */

export async function facturiEmise({ store, p }: Ctx): Promise<ReportOut> {
  const set = await loadDocs(store);
  const docs = set.invoices.filter((d) => d.docType !== "proforma" && d.issueDate >= p.from && d.issueDate <= p.to).sort((a, b) => b.issueDate.localeCompare(a.issueDate));
  const cur = new Map<string, { n: number; net: number; vat: number; total: number; paid: number }>();
  const top = new Map<string, { d: Doc; n: number; total: number }>();
  for (const d of docs) {
    const c = cur.get(d.currency) ?? { n: 0, net: 0, vat: 0, total: 0, paid: 0 };
    c.n += 1;
    c.net = round2(c.net + d.net);
    c.vat = round2(c.vat + d.vat);
    c.total = round2(c.total + d.total);
    c.paid = round2(c.paid + Math.min(d.paid, d.total));
    cur.set(d.currency, c);
    const k = `${d.partnerId || d.partnerName}|${d.currency}`;
    const t = top.get(k) ?? { d, n: 0, total: 0 };
    t.n += 1;
    t.total = round2(t.total + d.total);
    top.set(k, t);
  }
  const totals = Object.fromEntries([...cur].map(([c, v]) => [c, v.total]));
  const paid = Object.fromEntries([...cur].map(([c, v]) => [c, v.paid]));
  const unpaid = Object.fromEntries([...cur].map(([c, v]) => [c, round2(v.total - v.paid)]));
  const vat = Object.fromEntries([...cur].map(([c, v]) => [c, v.vat]));
  return {
    kpis: [{ label: "Facturi emise", value: fmtInt(docs.length), tone: "blue" }, ...curKpis("Total facturat", totals, "teal"), ...curKpis("Încasat", paid, "green"), ...curKpis("Neîncasat", unpaid, "amber"), ...curKpis("TVA de plată", vat, "violet")],
    notes: ["Perioada se aplică la data emiterii. Proformele și facturile anulate nu sunt incluse."],
    tables: [
      {
        title: "Totaluri pe monedă",
        cols: [{ label: "Monedă" }, { label: "Facturi", kind: "int" }, { label: "Fără TVA", kind: "money" }, { label: "TVA", kind: "money" }, { label: "Total", kind: "money" }, { label: "Încasat", kind: "money" }, { label: "Rest de încasat", kind: "money" }],
        rows: [...cur].sort((a, b) => curOrder(a[0], b[0])).map(([c, v]) => [c, v.n, v.net, v.vat, v.total, v.paid, round2(v.total - v.paid)]),
        empty: "Nicio factură în perioadă.",
      },
      {
        title: "Top clienți",
        cols: [{ label: "Client" }, { label: "Monedă" }, { label: "Facturi", kind: "int" }, { label: "Total facturat", kind: "money" }],
        rows: [...top.values()].sort((a, b) => curOrder(a.d.currency, b.d.currency) || b.total - a.total).filter((_, i, arr) => arr.slice(0, i + 1).filter((x) => x.d.currency === arr[i].d.currency).length <= 10).map((t) => [partnerCell(t.d), t.d.currency, t.n, t.total]),
        empty: "Nicio factură în perioadă.",
      },
      {
        title: "Facturi",
        cols: [{ label: "Serie/Nr." }, { label: "Client" }, { label: "Data", kind: "date" }, { label: "Scadență", kind: "date", hideBelow: "sm" }, { label: "Monedă", hideBelow: "sm" }, { label: "Total", kind: "money" }, { label: "Încasat", kind: "money", hideBelow: "md" }, { label: "Rest", kind: "money" }, { label: "Status", hideBelow: "md" }],
        rows: docs.map((d) => [docCell(d), partnerCell(d), d.issueDate, d.dueDate, d.currency, d.total, d.paid, d.remaining, statusText(d)]),
        empty: "Nicio factură în perioadă.",
      },
    ],
  };
}

/* ───────── Facturi întârziate ───────── */

export async function facturiIntarziate({ store, p, today }: Ctx): Promise<ReportOut> {
  const set = await loadDocs(store);
  const tab = p.tab === "primite" ? "primite" : "emise";
  const docs = (tab === "emise" ? set.invoices : [...set.carrier, ...set.vendor]).filter((d) => isOverdue(d, today)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const by = remainingByCur(docs);
  return {
    tabs: [{ key: "emise", label: "Facturi emise întârziate" }, { key: "primite", label: "Facturi primite întârziate" }],
    kpis: [{ label: "Facturi întârziate", value: fmtInt(docs.length), tone: "red" }, ...curKpis(tab === "emise" ? "De încasat" : "De plătit", by, "amber")],
    notes: ["Întârziat = scadența a trecut și factura nu este achitată (fără proforme)."],
    tables: [
      {
        title: tab === "emise" ? "Facturi emise întârziate" : "Facturi primite întârziate (transportatori și furnizori)",
        cols: [{ label: "Serie/Nr." }, { label: tab === "emise" ? "Client" : "Furnizor / transportator" }, { label: "Tip", hideBelow: "md" }, { label: "Emisă", kind: "date", hideBelow: "lg" }, { label: "Scadență", kind: "date" }, { label: "Zile întârziere", kind: "int" }, { label: "Monedă" }, { label: "Rest", kind: "money" }],
        rows: docs.map((d) => [docCell(d), partnerCell(d), d.kind === "carrier_invoice" ? "Transportator" : d.kind === "vendor_invoice" ? "Furnizor" : "Client", d.issueDate, d.dueDate, diffDays(d.dueDate, today), d.currency, d.remaining]),
        empty: "Nicio factură întârziată.",
      },
    ],
  };
}

/* ───────── De încasat / de plătit ───────── */

function buckets(docs: Doc[], today: string) {
  const we = weekEnd(today);
  const me = monthEnd(today);
  const defs: { key: string; label: string; test: (d: Doc) => boolean }[] = [
    { key: "over", label: "Depășite", test: (d) => d.dueDate < today },
    { key: "today", label: "Scadente azi", test: (d) => d.dueDate === today },
    { key: "week", label: "Săptămâna aceasta", test: (d) => d.dueDate > today && d.dueDate <= we },
    { key: "month", label: "Luna aceasta", test: (d) => d.dueDate > we && d.dueDate <= me },
    { key: "later", label: "Mai târziu", test: (d) => d.dueDate > me && d.dueDate > we },
  ];
  return defs.map((b) => ({ ...b, docs: docs.filter(b.test).sort((x, y) => x.dueDate.localeCompare(y.dueDate)) }));
}

async function dueReport({ store, today }: Ctx, mode: "in" | "out"): Promise<ReportOut> {
  const set = await loadDocs(store);
  const docs = (mode === "in" ? set.invoices : [...set.carrier, ...set.vendor]).filter((d) => isOpen(d) && d.dueDate);
  const bs = buckets(docs, today);
  const tables: ReportTable[] = bs.map((b) => ({
    title: `${b.label} (${b.docs.length})`,
    subtitle: b.docs.length ? fmtByCurrency(remainingByCur(b.docs)) : undefined,
    cols: [{ label: "Serie/Nr." }, { label: mode === "in" ? "Client" : "Furnizor / transportator" }, { label: "Scadență", kind: "date" }, { label: "Zile", kind: "int", signed: true, hideBelow: "sm" }, { label: "Monedă" }, { label: mode === "in" ? "Rest de încasat" : "Rest de plătit", kind: "money" }],
    rows: b.docs.map((d) => [docCell(d), partnerCell(d), d.dueDate, diffDays(today, d.dueDate), d.currency, d.remaining]),
    empty: "Nimic în această categorie.",
  }));
  return {
    kpis: bs.map((b, i) => ({ label: b.label, value: String(b.docs.length), hint: b.docs.length ? fmtByCurrency(remainingByCur(b.docs)) : "—", tone: (["red", "amber", "blue", "teal", "grey"] as const)[i] })),
    notes: ["Facturile deschise, grupate după scadență. Zile negative = întârziere. Proformele nu sunt incluse."],
    tables,
  };
}
export const deIncasat = (c: Ctx) => dueReport(c, "in");
export const dePlatit = (c: Ctx) => dueReport(c, "out");

/* ───────── Încasări / plăți ───────── */

export async function incasari({ store, p }: Ctx): Promise<ReportOut> {
  const set = await loadDocs(store);
  const tab = p.tab === "transportatori" || p.tab === "furnizori" ? p.tab : "clienti";
  const kind: Pay["kind"] = tab === "clienti" ? "invoice" : tab === "transportatori" ? "carrier_invoice" : "vendor_invoice";
  const pays = set.payments.filter((x) => x.kind === kind && x.date >= p.from && x.date <= p.to).sort((a, b) => b.date.localeCompare(a.date));
  const by = sumCur(pays.map((x) => ({ currency: x.currency, amount: x.amount })));
  const docPath = kind === "invoice" ? "/admin/facturi" : kind === "carrier_invoice" ? "/admin/facturi-transportatori" : "/admin/facturi-furnizori";
  return {
    tabs: [{ key: "clienti", label: "Încasări clienți" }, { key: "transportatori", label: "Plăți transportatori" }, { key: "furnizori", label: "Plăți furnizori" }],
    kpis: [{ label: tab === "clienti" ? "Încasări" : "Plăți", value: fmtInt(pays.length), tone: "blue" }, ...curKpis(tab === "clienti" ? "Total încasat" : "Total plătit", by, tab === "clienti" ? "green" : "amber")],
    notes: ["Perioada se aplică la data încasării / plății."],
    tables: [
      {
        title: tab === "clienti" ? "Încasări clienți" : tab === "transportatori" ? "Plăți transportatori" : "Plăți furnizori",
        cols: [{ label: "Data", kind: "date" }, { label: tab === "clienti" ? "Client" : "Beneficiar" }, { label: "Factura" }, { label: "Metodă", hideBelow: "md" }, { label: "Chitanță / notă", hideBelow: "lg" }, { label: "Monedă" }, { label: "Sumă", kind: "money" }],
        rows: pays.map((x) => [x.date, x.partnerName, { text: x.docNumber, href: `${docPath}/${x.docId}` }, PAYMENT_METHODS[x.method as PaymentMethod] ?? x.method, [x.receipt, x.note].filter(Boolean).join(" · ") || null, x.currency, x.amount]),
        empty: "Nicio înregistrare în perioadă.",
      },
    ],
  };
}

/* ───────── Cash flow ───────── */

export async function cashFlow({ store, p, today }: Ctx): Promise<ReportOut> {
  const set = await loadDocs(store);
  const tab = p.tab === "previzionat" ? "previzionat" : "curent";
  const tabs = [{ key: "curent", label: "Cashflow curent" }, { key: "previzionat", label: "Cashflow previzionat" }];

  if (tab === "curent") {
    const m = new Map<string, { in: number; out: number }>();
    for (const x of set.payments) {
      if (x.date < p.from || x.date > p.to) continue;
      const k = `${x.date.slice(0, 7)}|${x.currency}`;
      const e = m.get(k) ?? { in: 0, out: 0 };
      e[x.direction] = round2(e[x.direction] + x.amount);
      m.set(k, e);
    }
    const rows = [...m.entries()].map(([k, v]) => ({ ym: k.split("|")[0], c: k.split("|")[1], ...v })).sort((a, b) => a.ym.localeCompare(b.ym) || curOrder(a.c, b.c));
    const tin = sumCur(rows.map((r) => ({ currency: r.c, amount: r.in })));
    const tout = sumCur(rows.map((r) => ({ currency: r.c, amount: r.out })));
    const net = sumCur(rows.map((r) => ({ currency: r.c, amount: r.in - r.out })));
    return {
      tabs,
      kpis: [...curKpis("Încasări", tin, "green"), ...curKpis("Plăți", tout, "amber"), ...curKpis("Net", net, "blue")],
      notes: ["Încasările și plățile efective din perioadă, pe lună și monedă. Sumele pe monede diferite nu se adună. Cost / km = toate costurile vehiculului în EUR (curs BNR curent) împărțite la km de rută ai comenzilor descărcate sau finalizate în perioadă."],
      tables: [
        {
          title: "Cashflow curent",
          cols: [{ label: "Luna" }, { label: "Monedă" }, { label: "Încasări", kind: "money" }, { label: "Plăți", kind: "money" }, { label: "Net", kind: "money", signed: true }],
          rows: rows.map((r) => [{ text: monthLabel(r.ym, true), csv: r.ym }, r.c, r.in, r.out, round2(r.in - r.out)]),
          empty: "Nicio încasare sau plată în perioadă.",
        },
      ],
    };
  }

  // forecast: open invoices by due date, overdue + next 8 weeks (Mon–Sun, first week starts today)
  const ins = set.invoices.filter(isOpen);
  const outs = [...set.carrier, ...set.vendor].filter(isOpen);
  type B = { label: string; from: string; to: string };
  const bs: B[] = [{ label: "Depășite", from: "0000-01-01", to: addDaysIso(today, -1) }];
  let start = today;
  for (let i = 0; i < 8; i++) {
    const end = weekEnd(start);
    bs.push({ label: `${shortDate(start)} – ${shortDate(end)}`, from: start, to: end });
    start = addDaysIso(end, 1);
  }
  const currencies = [...new Set([...ins, ...outs].map((d) => d.currency))].sort(curOrder);
  const rows: Cell[][] = [];
  for (const c of currencies) {
    let cum = 0;
    for (const b of bs) {
      const a = round2(ins.filter((d) => d.currency === c && d.dueDate >= b.from && d.dueDate <= b.to).reduce((s, d) => s + d.remaining, 0));
      const o = round2(outs.filter((d) => d.currency === c && d.dueDate >= b.from && d.dueDate <= b.to).reduce((s, d) => s + d.remaining, 0));
      cum = round2(cum + a - o);
      rows.push([b.label, c, a, o, round2(a - o), cum]);
    }
  }
  const lastTo = bs[bs.length - 1].to;
  const inAll = sumCur(ins.filter((d) => d.dueDate <= lastTo).map((d) => ({ currency: d.currency, amount: d.remaining })));
  const outAll = sumCur(outs.filter((d) => d.dueDate <= lastTo).map((d) => ({ currency: d.currency, amount: d.remaining })));
  return {
    tabs,
    kpis: [...curKpis("De încasat (8 săpt.)", inAll, "green"), ...curKpis("De plătit (8 săpt.)", outAll, "amber")],
    notes: ["Previziune după scadențele facturilor deschise, pentru următoarele 8 săptămâni. Facturile depășite sunt grupate separat. Nu se ține cont de comportamentul de plată al clienților."],
    tables: [
      {
        title: "Cashflow previzionat",
        cols: [{ label: "Perioadă" }, { label: "Monedă" }, { label: "De încasat", kind: "money" }, { label: "De plătit", kind: "money" }, { label: "Net", kind: "money", signed: true }, { label: "Cumulat", kind: "money", signed: true, hideBelow: "sm" }],
        rows,
        empty: "Nicio factură deschisă.",
      },
    ],
  };
}

/* ───────── Cheltuieli ───────── */

export async function cheltuieli({ store, p, rates }: Ctx): Promise<ReportOut> {
  const [vinv, exp, vehicles, orders] = await Promise.all([store.all<VendorInvoiceData>("vendor_invoice"), store.all<ExpenseData>("expense"), store.all<VehicleData>("vehicle"), store.all<OrderData>("order")]);
  const perKm = new Map(vehicleCosts({ vehicles, orders, expenses: exp, invoices: vinv, from: p.from, to: p.to, toEur: converterFromRates(rates) }).map((r) => [r.plate, r]));
  const costKm = (plateLabel: string): Cell => {
    const r = perKm.get(plateLabel);
    return r?.costPerKm != null ? Math.round(r.costPerKm * 100) / 100 : "—";
  };
  type Item = { category: string; type: "direct" | "indirect"; vehicleId?: string; currency: Currency; amount: number };
  const items: Item[] = [];
  for (const r of vinv) if (r.data.issueDate >= p.from && r.data.issueDate <= p.to) items.push({ category: r.data.category || "Altele", type: r.data.expenseType, vehicleId: r.data.vehicleId, currency: r.data.currency, amount: r.data.totals?.net ?? 0 });
  for (const r of exp) if (r.data.date >= p.from && r.data.date <= p.to) items.push({ category: r.data.category || "Altele", type: r.data.expenseType, vehicleId: r.data.vehicleId, currency: r.data.currency, amount: r.data.amount });
  const plate = new Map(vehicles.map((v) => [v.id, v.data.plate]));
  const agg = <K extends string>(key: (i: Item) => K) => {
    const m = new Map<string, { k: K; c: Currency; n: number; total: number; direct: number; indirect: number }>();
    for (const i of items) {
      const k = key(i);
      const id = `${k}|${i.currency}`;
      const e = m.get(id) ?? { k, c: i.currency, n: 0, total: 0, direct: 0, indirect: 0 };
      e.n += 1;
      e.total = round2(e.total + i.amount);
      if (i.type === "direct") e.direct = round2(e.direct + i.amount);
      else e.indirect = round2(e.indirect + i.amount);
      m.set(id, e);
    }
    return [...m.values()];
  };
  const byCat = agg((i) => i.category).sort((a, b) => curOrder(a.c, b.c) || b.total - a.total);
  const byVeh = agg((i) => (i.vehicleId ? plate.get(i.vehicleId) ?? "Vehicul șters" : "Fără vehicul")).sort((a, b) => curOrder(a.c, b.c) || b.total - a.total);
  const byType = agg((i) => (i.type === "direct" ? "Directe" : "Indirecte")).sort((a, b) => curOrder(a.c, b.c) || a.k.localeCompare(b.k));
  const total = sumCur(items.map((i) => ({ currency: i.currency, amount: i.amount })));
  const direct = sumCur(items.filter((i) => i.type === "direct").map((i) => ({ currency: i.currency, amount: i.amount })));
  const ind = sumCur(items.filter((i) => i.type === "indirect").map((i) => ({ currency: i.currency, amount: i.amount })));
  return {
    kpis: [...curKpis("Total cheltuieli", total, "amber"), ...curKpis("Directe", direct, "blue"), ...curKpis("Indirecte", ind, "violet")],
    notes: ["Facturi de la furnizori (fără TVA) și cheltuieli introduse manual, după data documentului. Sumele pe monede diferite nu se adună."],
    tables: [
      { title: "Pe categorie", cols: [{ label: "Categorie" }, { label: "Monedă" }, { label: "Documente", kind: "int" }, { label: "Direct", kind: "money", hideBelow: "sm" }, { label: "Indirect", kind: "money", hideBelow: "sm" }, { label: "Total", kind: "money" }], rows: byCat.map((e) => [e.k, e.c, e.n, e.direct, e.indirect, e.total]), empty: "Nicio cheltuială în perioadă." },
      { title: "Pe vehicul", cols: [{ label: "Vehicul" }, { label: "Monedă" }, { label: "Documente", kind: "int" }, { label: "Direct", kind: "money", hideBelow: "sm" }, { label: "Indirect", kind: "money", hideBelow: "sm" }, { label: "Total", kind: "money" }, { label: "Cost / km (EUR)", kind: "money", hideBelow: "md" }], rows: byVeh.map((e) => [e.k, e.c, e.n, e.direct, e.indirect, e.total, costKm(e.k)]), empty: "Nicio cheltuială în perioadă." },
      { title: "Directe vs indirecte", cols: [{ label: "Tip" }, { label: "Monedă" }, { label: "Documente", kind: "int" }, { label: "Total", kind: "money" }], rows: byType.map((e) => [e.k, e.c, e.n, e.total]), empty: "Nicio cheltuială în perioadă." },
    ],
  };
}


