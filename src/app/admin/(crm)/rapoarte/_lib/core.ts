/**
 * Shared report engine (server only): periods, filters, BNR rates, order maths, open documents, payments, CSV.
 * Used by /admin (dashboard), /admin/rapoarte/*, and /admin/import-export.
 */
import {
  CURRENCIES,
  orderMargin,
  round2,
  today as bucharestToday,
  type CarrierInvoiceData,
  type Currency,
  type InvoiceData,
  type OrderData,
  type PaymentData,
  type VendorInvoiceData,
} from "@/lib/tms/kinds";
import { bnrHistory, bnrRate } from "@/lib/tms/fx";
import type { Tone } from "@/lib/tms/status";
import type { TmsRecord, TmsStore } from "@/lib/tms/types";

/* ───────── dates ───────── */

export const todayIso = bucharestToday;
const utc = (d: string) => new Date(`${d}T12:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
export function monthEnd(d: string) {
  const [y, m] = d.split("-").map(Number);
  return iso(new Date(Date.UTC(y, m, 0, 12)));
}
export function addMonths(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1, 12));
  return iso(d).slice(0, 7);
}
export function addDaysIso(d: string, n: number) {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return iso(x);
}
export function addYearsIso(d: string, n: number) {
  const x = utc(d);
  x.setUTCFullYear(x.getUTCFullYear() + n);
  return iso(x);
}
export const diffDays = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
/** Sunday of the week containing d. */
export function weekEnd(d: string) {
  const dow = utc(d).getUTCDay();
  return addDaysIso(d, (7 - dow) % 7);
}
/** Monday of the week containing d. */
export function weekStart(d: string) {
  const dow = utc(d).getUTCDay();
  return addDaysIso(d, -((dow + 6) % 7));
}
export function monthLabel(ym: string, long = false) {
  return utc(`${ym}-01`).toLocaleDateString("ro-RO", { month: long ? "long" : "short", year: "numeric", timeZone: "UTC" });
}
export const shortDate = (d: string) => utc(d).toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

/* ───────── query params ───────── */

export type SP = Record<string, string | string[] | undefined>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export type DateType = "order" | "loading" | "unloading";
export type Params = {
  from: string;
  to: string;
  cur: Currency;
  client: string;
  carrier: string;
  tt: string;
  dt: DateType;
  vat: "net" | "gross";
  tab: string;
  user: string;
};

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

export function parseParams(sp: SP, def?: { from: string; to: string }): Params {
  const t = todayIso();
  const from = one(sp.from);
  const to = one(sp.to);
  const cur = one(sp.cur);
  const dt = one(sp.dt);
  const f = isDate(from) ? from : def?.from ?? monthStart(t);
  const e = isDate(to) ? to : def?.to ?? monthEnd(t);
  return {
    from: f <= e ? f : e,
    to: f <= e ? e : f,
    cur: (CURRENCIES as readonly string[]).includes(cur) ? (cur as Currency) : "EUR",
    client: one(sp.client),
    carrier: one(sp.carrier),
    tt: one(sp.tt),
    dt: dt === "loading" || dt === "unloading" ? dt : "order",
    vat: one(sp.vat) === "gross" ? "gross" : "net",
    tab: one(sp.tab),
    user: one(sp.user),
  };
}

/* ───────── BNR rates ───────── */

export type Rates = Partial<Record<string, number>>;

/** RON per 1 unit for every supported currency (RON = 1). Missing when BNR is unreachable. */
export async function loadRates(): Promise<Rates> {
  await bnrHistory(); // warms the shared cache with a single fetch
  const out: Rates = { RON: 1 };
  for (const c of CURRENCIES) {
    const r = await bnrRate(c);
    if (r) out[c] = r.rate;
  }
  return out;
}

/** Same maths as fx.convert() on pre-loaded rates; null when a rate is missing. */
export function conv(rates: Rates, amount: number, from: string, to: string): number | null {
  if (from === to) return amount;
  const a = rates[from];
  const b = rates[to];
  if (!a || !b) return null;
  return round2((amount * a) / b);
}

/* ───────── orders ───────── */

export type OrderRec = TmsRecord<OrderData>;

export function orderDate(o: OrderData, dt: DateType): string {
  if (dt === "loading") return o.stops.find((s) => s.kind === "load")?.date ?? o.loadedAt?.slice(0, 10) ?? o.date;
  if (dt === "unloading") return [...o.stops].reverse().find((s) => s.kind === "unload")?.date ?? o.unloadedAt?.slice(0, 10) ?? o.date;
  return o.date;
}

/** Revenue and cost in their own currencies (own-fleet orders have no carrier cost). */
function orderParts(o: OrderData, vat: "net" | "gross") {
  const gross = vat === "gross";
  const k = (rate: number) => (gross ? 1 + (rate || 0) / 100 : 1);
  let rev = (o.client.price ?? 0) * k(o.client.vatRate);
  let cost = o.transportType === "road_own_fleet" ? 0 : (o.carrier.price ?? 0) * k(o.carrier.vatRate);
  for (const c of o.extraCosts ?? []) {
    if (c.side === "client" && c.currency === o.client.currency) rev += c.amount * k(c.vatRate);
    if (c.side === "carrier" && c.currency === o.carrier.currency && o.transportType !== "road_own_fleet") cost += c.amount * k(c.vatRate);
  }
  return { rev, revCur: o.client.currency, cost, costCur: o.carrier.currency };
}

export type Fin = { revenue: number; cost: number; margin: number; pct: number; currency: Currency };

/** Order revenue/cost/margin expressed in `cur` (BNR conversion when currencies differ). Null when a rate is missing. */
export function orderIn(o: OrderData, rates: Rates, cur: Currency, vat: "net" | "gross" = "net"): Fin | null {
  if (vat === "net") {
    const m = orderMargin(o);
    if (m && m.currency === cur) return { revenue: m.revenue, cost: m.cost, margin: m.margin, pct: m.percent, currency: cur };
  }
  const p = orderParts(o, vat);
  const revenue = conv(rates, p.rev, p.revCur, cur);
  const cost = p.cost === 0 ? 0 : conv(rates, p.cost, p.costCur, cur);
  if (revenue == null || cost == null) return null;
  const margin = round2(revenue - cost);
  return { revenue: round2(revenue), cost: round2(cost), margin, pct: revenue > 0 ? round2((margin / revenue) * 100) : 0, currency: cur };
}

export const sumFin = (items: Fin[]) => {
  let revenue = 0;
  let cost = 0;
  for (const f of items) {
    revenue += f.revenue;
    cost += f.cost;
  }
  revenue = round2(revenue);
  cost = round2(cost);
  const margin = round2(revenue - cost);
  return { revenue, cost, margin, pct: revenue > 0 ? round2((margin / revenue) * 100) : 0 };
};

export const pctOf = (margin: number, revenue: number) => (revenue > 0 ? round2((margin / revenue) * 100) : 0);

export type OrderRow = { rec: OrderRec; d: OrderData; date: string; fin: Fin | null };

/** Orders inside the period and filters (cancelled kept: callers decide). Fin is expressed in p.cur. */
export function selectOrders(orders: OrderRec[], p: Params, rates: Rates): OrderRow[] {
  const out: OrderRow[] = [];
  for (const rec of orders) {
    const d = rec.data;
    if (p.client && d.clientId !== p.client && d.client.partnerId !== p.client) continue;
    if (p.carrier && d.carrierId !== p.carrier && d.carrier.partnerId !== p.carrier) continue;
    if (p.tt && d.transportType !== p.tt) continue;
    if (p.user && (d.forwarderName ?? "") !== p.user) continue;
    const date = orderDate(d, p.dt);
    if (date < p.from || date > p.to) continue;
    out.push({ rec, d, date, fin: orderIn(d, rates, p.cur, p.vat) });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export const nameMap = (rows: { id: string; title?: string; data: { name?: string } }[]) => new Map(rows.map((r) => [r.id, r.data.name ?? r.title ?? "—"]));

/* ───────── open documents (receivables / payables) ───────── */

export type DocKind = "invoice" | "carrier_invoice" | "vendor_invoice";
export type Doc = {
  id: string;
  kind: DocKind;
  number: string;
  partnerId: string;
  partnerName: string;
  issueDate: string;
  dueDate: string;
  currency: Currency;
  net: number;
  vat: number;
  total: number;
  paid: number;
  remaining: number;
  status: string;
  docType?: string;
  href: string;
};

export type DocSet = { invoices: Doc[]; carrier: Doc[]; vendor: Doc[]; payments: Pay[] };

export type Pay = {
  id: string;
  direction: "in" | "out";
  kind: DocKind;
  docId: string;
  docNumber: string;
  partnerId: string;
  partnerName: string;
  date: string;
  amount: number;
  currency: Currency;
  method: string;
  receipt?: string;
  note?: string;
};

/** Loads invoices, carrier invoices, vendor invoices and payments once. Cancelled documents are dropped. */
export async function loadDocs(store: TmsStore): Promise<DocSet> {
  const [inv, car, ven, pay] = await Promise.all([
    store.all<InvoiceData>("invoice"),
    store.all<CarrierInvoiceData>("carrier_invoice"),
    store.all<VendorInvoiceData>("vendor_invoice"),
    store.all<PaymentData>("payment"),
  ]);
  const invoices: Doc[] = inv
    .filter((r) => r.status !== "cancelled")
    .map((r) => ({
      id: r.id,
      kind: "invoice" as const,
      number: r.number ?? "—",
      partnerId: r.data.partnerId,
      partnerName: r.data.partnerName ?? "—",
      issueDate: r.data.issueDate,
      dueDate: r.data.dueDate,
      currency: r.data.currency,
      net: r.data.totals?.net ?? 0,
      vat: r.data.totals?.vat ?? 0,
      total: r.data.totals?.total ?? 0,
      paid: r.data.paid ?? 0,
      remaining: round2((r.data.totals?.total ?? 0) - (r.data.paid ?? 0)),
      status: r.status ?? "unpaid",
      docType: r.data.docType,
      href: `/admin/facturi/${r.id}`,
    }));
  const carrier: Doc[] = car.map((r) => ({
    id: r.id,
    kind: "carrier_invoice" as const,
    number: r.data.invoiceNumber || r.number || "—",
    partnerId: r.data.partnerId,
    partnerName: r.data.partnerName ?? "—",
    issueDate: r.data.issueDate,
    dueDate: r.data.dueDate,
    currency: r.data.currency,
    net: r.data.totals?.net ?? 0,
    vat: r.data.totals?.vat ?? 0,
    total: r.data.totals?.total ?? 0,
    paid: r.data.paid ?? 0,
    remaining: round2((r.data.totals?.total ?? 0) - (r.data.paid ?? 0)),
    status: r.status ?? "unpaid",
    docType: r.data.docType,
    href: `/admin/facturi-transportatori/${r.id}`,
  }));
  const vendor: Doc[] = ven.map((r) => ({
    id: r.id,
    kind: "vendor_invoice" as const,
    number: r.data.invoiceNumber || r.number || "—",
    partnerId: r.data.partnerId,
    partnerName: r.data.partnerName ?? "—",
    issueDate: r.data.issueDate,
    dueDate: r.data.dueDate,
    currency: r.data.currency,
    net: r.data.totals?.net ?? 0,
    vat: r.data.totals?.vat ?? 0,
    total: r.data.totals?.total ?? 0,
    paid: r.data.paid ?? 0,
    remaining: round2((r.data.totals?.total ?? 0) - (r.data.paid ?? 0)),
    status: r.status ?? "unpaid",
    href: `/admin/facturi-furnizori/${r.id}`,
  }));

  // Payments: independent payment records first; invoices' embedded payments only when the invoice has no payment record.
  const byDoc = new Map<string, Doc>();
  for (const d of [...invoices, ...carrier, ...vendor]) byDoc.set(d.id, d);
  const payments: Pay[] = [];
  const covered = new Set<string>();
  for (const r of pay) {
    covered.add(r.data.invoiceId);
    const doc = byDoc.get(r.data.invoiceId);
    payments.push({
      id: r.id,
      direction: r.data.direction,
      kind: r.data.invoiceKind,
      docId: r.data.invoiceId,
      docNumber: doc?.number ?? "—",
      partnerId: r.data.partnerId ?? doc?.partnerId ?? "",
      partnerName: r.data.partnerName ?? doc?.partnerName ?? "—",
      date: r.data.date,
      amount: r.data.amount,
      currency: r.data.currency,
      method: r.data.method,
      receipt: r.data.receiptNumber,
      note: r.data.note,
    });
  }
  const embedded = (kind: DocKind, direction: "in" | "out", rows: { id: string; data: { payments?: { id: string; date: string; amount: number; method: string; note?: string }[] } }[]) => {
    for (const r of rows) {
      const doc = byDoc.get(r.id);
      if (!doc || covered.has(r.id)) continue;
      for (const p of r.data.payments ?? []) {
        payments.push({ id: p.id, direction, kind, docId: r.id, docNumber: doc.number, partnerId: doc.partnerId, partnerName: doc.partnerName, date: p.date, amount: p.amount, currency: doc.currency, method: p.method, note: p.note });
      }
    }
  };
  embedded("invoice", "in", inv);
  embedded("carrier_invoice", "out", car);
  embedded("vendor_invoice", "out", ven);
  return { invoices, carrier, vendor, payments };
}

/** Counts as receivable/payable: not paid/cancelled, not proforma, something left to pay. */
export const isOpen = (d: Doc) => d.status !== "paid" && d.status !== "cancelled" && d.docType !== "proforma" && d.remaining > 0.005;
export const isOverdue = (d: Doc, today: string) => isOpen(d) && !!d.dueDate && d.dueDate < today;

export function sumCur(items: { currency: string; amount: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[i.currency] = round2((out[i.currency] ?? 0) + i.amount);
  return out;
}
export const remainingByCur = (docs: Doc[]) => sumCur(docs.map((d) => ({ currency: d.currency, amount: d.remaining })));
export const curOrder = (a: string, b: string) => CURRENCIES.indexOf(a as Currency) - CURRENCIES.indexOf(b as Currency);

/* ───────── report output model + CSV ───────── */

export type ColKind = "text" | "int" | "money" | "pct" | "date";
export type Col = { label: string; kind?: ColKind; hideBelow?: "sm" | "md" | "lg"; signed?: boolean };
export type Cell = string | number | null | { text: string; href?: string; tone?: Tone; csv?: string | number };
export type ReportTable = { title?: string; subtitle?: string; cols: Col[]; rows: Cell[][]; foot?: Cell[]; empty?: string };
export type ReportKpi = { label: string; value: string; hint?: string; tone?: Tone };
export type ReportOut = {
  kpis?: ReportKpi[];
  tables: ReportTable[];
  notes?: string[];
  tabs?: { key: string; label: string }[];
  options?: { clients?: [string, string][]; carriers?: [string, string][]; users?: [string, string][] };
};

export const cellCsv = (c: Cell): string | number => {
  if (c == null) return "";
  if (typeof c === "object") return c.csv ?? c.text;
  return c;
};

function csvValue(v: string | number): string {
  if (typeof v === "number") return Number.isFinite(v) ? String(v).replace(".", ",") : "";
  const s = v.replace(/\r?\n/g, " ");
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** UTF-8 BOM, `;` separator, CRLF (opens straight in Excel with Romanian locale). */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return `﻿${rows.map((r) => r.map((v) => csvValue(v ?? "")).join(";")).join("\r\n")}\r\n`;
}

export function csvResponse(filename: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function reportToCsv(out: ReportOut): string {
  const rows: (string | number | null)[][] = [];
  out.tables.forEach((t, i) => {
    if (i > 0) rows.push([]);
    if (t.title) rows.push([t.title]);
    rows.push(t.cols.map((c) => c.label));
    for (const r of t.rows) rows.push(r.map(cellCsv));
    if (t.foot) rows.push(t.foot.map(cellCsv));
  });
  return toCsv(rows);
}
