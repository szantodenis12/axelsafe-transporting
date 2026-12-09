/**
 * Facturi: server helpers (order → invoice lines, order links, payment settlement). SERVER ONLY.
 */
import { getCompany, getNomenclatures, peekDocNumber, seriesFor } from "@/lib/tms/settings";
import { routeLabel, type ClientData, type Currency, type InvoiceData, type InvoiceLine, type OrderData, type SeriesDoc } from "@/lib/tms/kinds";
import type { Actor, TmsRecord, TmsStore } from "@/lib/tms/types";
import { vatKeyForPartner, type OrderOption } from "./shared";

export const EPS = 0.005;

const dash = (s?: string) => s?.replace(/\s*\([A-Z]{2}\)\s*$/, "") ?? "";

/** Rândurile propuse pentru o comandă: transportul + costurile suplimentare din partea clientului. */
export function linesForOrder(order: TmsRecord<OrderData>, client: TmsRecord<ClientData> | undefined, service: string): InvoiceLine[] {
  const o = order.data;
  const vatKey = vatKeyForPartner(client?.data.address.country, client?.data.vatNumber, o.client.vatRate);
  const rl = routeLabel(o.stops ?? []);
  const from = o.route?.from || dash(rl.from) || "—";
  const to = o.route?.to || dash(rl.to) || "—";
  const parts = [`Transport ${from} → ${to}`];
  if (o.clientRef) parts.push(`ref. ${o.clientRef}`);
  if (o.vehicle?.plate) parts.push(`nr. auto ${o.vehicle.plate}`);
  parts.push(`comanda ${order.number ?? order.id.slice(0, 8)}`);
  const lines: InvoiceLine[] = [{ service, description: parts.join(", "), unit: "transport", quantity: 1, price: o.client.price ?? 0, vatKey, orderId: order.id }];
  for (const c of o.extraCosts ?? []) {
    if (c.side !== "client" || c.currency !== o.client.currency) continue;
    lines.push({ service: c.category === "Taxe de drum" ? "Taxe de drum" : c.category === "Staționare" ? "Taxe de staționare" : "Refacturare cheltuieli", description: [c.category, c.note, `comanda ${order.number ?? ""}`].filter(Boolean).join(" – "), unit: "bucată", quantity: 1, price: c.amount, vatKey, orderId: order.id });
  }
  return lines;
}

/** Comenzi încă nefacturate (plus cele deja legate de factura curentă) pentru selectorul din formular. */
export async function loadOrderOptions(store: TmsStore, includeIds: string[] = []): Promise<OrderOption[]> {
  const [orders, clients, nom] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client"), getNomenclatures(store)]);
  const cmap = new Map(clients.map((c) => [c.id, c]));
  const service = nom.invoiceServices[0] ?? "Servicii de transport rutier";
  const out: OrderOption[] = [];
  for (const o of orders) {
    const keep = includeIds.includes(o.id);
    if (!keep && (o.status === "cancelled" || o.status === "no_invoice" || (o.data.invoiceIds ?? []).length > 0)) continue;
    const cid = o.data.clientId ?? o.data.client.partnerId;
    if (!cid) continue;
    const client = cmap.get(cid);
    out.push({
      id: o.id,
      number: o.number ?? o.id.slice(0, 8),
      clientId: cid,
      label: `${o.number ?? o.id.slice(0, 8)} · ${[o.data.route?.from, o.data.route?.to].filter(Boolean).join(" → ") || "—"}${o.data.clientRef ? ` · ${o.data.clientRef}` : ""}`,
      currency: o.data.client.currency,
      dueDays: o.data.client.paymentTermDays ?? client?.data.paymentTermDays ?? 30,
      lines: linesForOrder(o, client, service),
    });
  }
  return out.sort((a, b) => b.number.localeCompare(a.number, "ro", { numeric: true }));
}

export type SeriesOption = { name: string; preview: string; isDefault: boolean };

export async function loadSeriesOptions(store: TmsStore): Promise<Record<"invoice" | "proforma" | "debit_note", SeriesOption[]>> {
  const one = async (doc: SeriesDoc) => {
    const list = await seriesFor(store, doc);
    return Promise.all(list.map(async (s) => ({ name: s.name, preview: await peekDocNumber(store, doc, s.name), isDefault: !!s.isDefault })));
  };
  const [invoice, proforma, debit_note] = await Promise.all([one("invoice"), one("proforma"), one("debit_note")]);
  return { invoice, proforma, debit_note };
}

export const seriesDocOf = (docType: InvoiceData["docType"]): SeriesDoc => (docType === "proforma" ? "proforma" : docType === "debit_note" ? "debit_note" : "invoice");

export async function loadFormContext(store: TmsStore, includeOrderIds: string[] = []) {
  const [clients, orders, company, nom, series] = await Promise.all([store.all<ClientData>("client"), loadOrderOptions(store, includeOrderIds), getCompany(store), getNomenclatures(store), loadSeriesOptions(store)]);
  return {
    clients: clients
      .filter((c) => !c.data.prospect)
      .map((c) => ({ id: c.id, name: c.data.name, country: c.data.address.country ?? "RO", vatNumber: c.data.vatNumber ?? "", dueDays: c.data.paymentTermDays ?? company.defaultPaymentTermDays ?? 30, currency: (c.data.currency ?? "EUR") as Currency }))
      .sort((a, b) => a.name.localeCompare(b.name, "ro")),
    orders,
    banks: company.banks,
    series,
    services: nom.invoiceServices,
    invoiceNotes: company.invoiceNotes ?? "",
  };
}

/** Adaugă / scoate id-ul facturii din `data.invoiceIds` al comenzilor. */
export async function linkOrders(store: TmsStore, actor: Actor, invoiceId: string, add: string[], remove: string[], field: "invoiceIds" | "carrierInvoiceIds" = "invoiceIds") {
  const ids = [...new Set([...add, ...remove])];
  if (!ids.length) return;
  const orders = await store.getMany<OrderData>(ids);
  for (const o of orders) {
    const cur = o.data[field] ?? [];
    let next = cur;
    if (add.includes(o.id) && !cur.includes(invoiceId)) next = [...cur, invoiceId];
    if (remove.includes(o.id) && !add.includes(o.id)) next = next.filter((x) => x !== invoiceId);
    if (next.length !== cur.length) await store.update<OrderData>(o.id, { data: { [field]: next } }, actor);
  }
}

export function settleStatus(paid: number, total: number): "unpaid" | "partial" | "paid" {
  if (paid <= EPS) return "unpaid";
  if (paid >= total - EPS) return "paid";
  return "partial";
}

/** Tipul de document → eticheta serie. */
export const isOverdue = (due: string | undefined, today: string) => !!due && due < today;

/* ───────── payments (shared by facturi, facturi-transportatori, facturi-furnizori) ───────── */

import { nextDocNumber, defaultSeries } from "@/lib/tms/settings";
import { round2, type PaymentData, type PaymentMethod } from "@/lib/tms/kinds";

export type PayableData = {
  currency: Currency;
  totals: { net: number; vat: number; total: number };
  paid: number;
  partnerId: string;
  partnerName?: string;
  payments?: { id: string; date: string; amount: number; method: PaymentMethod; note?: string; receiptNumber?: string }[];
};

/** Înregistrează o încasare / plată: record `payment` + actualizează factura (paid, status, payments). */
export async function addPaymentTo<T extends PayableData>(
  store: TmsStore,
  actor: Actor,
  rec: TmsRecord<T>,
  kind: PaymentData["invoiceKind"],
  p: { date: string; amount: number; method: PaymentMethod; note?: string; receipt?: boolean },
): Promise<string> {
  const direction: PaymentData["direction"] = kind === "invoice" ? "in" : "out";
  const remaining = round2(rec.data.totals.total - rec.data.paid);
  if (p.amount <= 0) throw new Error("Suma trebuie să fie pozitivă.");
  if (p.amount > remaining + EPS) throw new Error(`Suma depășește restul de plată (${remaining.toFixed(2).replace(".", ",")} ${rec.data.currency}).`);
  const receiptNumber = p.receipt && direction === "in" ? await nextDocNumber(store, "receipt", await defaultSeries(store, "receipt")) : undefined;
  const pay = await store.insert<PaymentData>(
    "payment",
    {
      number: receiptNumber,
      title: `${direction === "in" ? "Încasare" : "Plată"} ${rec.number ?? rec.title ?? ""}`.trim(),
      data: { direction, invoiceId: rec.id, invoiceKind: kind, partnerId: rec.data.partnerId, partnerName: rec.data.partnerName, date: p.date, amount: p.amount, currency: rec.data.currency, method: p.method, receiptNumber, note: p.note },
    },
    actor,
  );
  const payments = [...(rec.data.payments ?? []), { id: pay.id, date: p.date, amount: p.amount, method: p.method, note: p.note, receiptNumber }];
  const paid = round2(payments.reduce((s, x) => s + x.amount, 0));
  const status = settleStatus(paid, rec.data.totals.total);
  await store.update<T>(rec.id, { status, data: { paid, payments } as unknown as Partial<T> }, actor, { action: "payment", message: `${direction === "in" ? "Încasare" : "Plată"} ${p.amount.toFixed(2).replace(".", ",")} ${rec.data.currency}${receiptNumber ? ` (chitanța ${receiptNumber})` : ""}` });
  return status;
}

export async function removePaymentFrom<T extends PayableData>(store: TmsStore, actor: Actor, rec: TmsRecord<T>, paymentId: string) {
  const payments = (rec.data.payments ?? []).filter((x) => x.id !== paymentId);
  const paid = round2(payments.reduce((s, x) => s + x.amount, 0));
  const status = settleStatus(paid, rec.data.totals.total);
  await store.update<T>(rec.id, { status, data: { paid, payments } as unknown as Partial<T> }, actor, { action: "payment", message: "Plată ștearsă" });
  await store.update(paymentId, { archived: true }, actor);
}

/** Un document de tipul cerut, altfel eroare citibilă. */
export async function getOfKind<T>(store: TmsStore, id: string, kind: TmsRecord["kind"], label: string): Promise<TmsRecord<T>> {
  const rec = await store.get<T>(id);
  if (!rec || rec.kind !== kind) throw new Error(`${label} nu a fost găsită.`);
  return rec;
}

/* ───────── uploads ───────── */

const OK_EXT = ["pdf", "jpg", "jpeg", "png", "webp", "heic", "xml"];
const MIME: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", xml: "application/xml" };

/** Validează și încarcă un fișier (max 20 MB; pdf/jpg/png/webp/heic/xml). Returnează null dacă nu s-a ales niciun fișier. */
export async function saveUpload(store: TmsStore, recordId: string, file: FormDataEntryValue | null): Promise<{ path: string; name: string } | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!OK_EXT.includes(ext)) throw new Error("Tip de fișier neacceptat (pdf, jpg, png, webp, heic sau xml).");
  if (file.size > 20 * 1024 * 1024) throw new Error("Fișierul depășește 20 MB.");
  const name = file.name.replace(/[^\w.\-]+/g, "_");
  const path = await store.uploadFile(recordId, { name, type: file.type || MIME[ext], bytes: new Uint8Array(await file.arrayBuffer()) });
  return { path, name: file.name };
}

export const fileHref = (path: string) => `/admin/fisiere?path=${encodeURIComponent(path)}`;
