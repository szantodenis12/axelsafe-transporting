"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { all, clean, guard, isIsoDate, num, req, rowNum, rowStr, rows, str, type ActionState } from "@/lib/tms/forms";
import { defaultSeries, nextDocNumber } from "@/lib/tms/settings";
import { EFACTURA_STATUS, INVOICE_DOC_TYPES, PAYMENT_METHODS, VAT_CODES, addDays, invoiceTotals, round2, today, type ClientData, type Currency, type EfacturaStatus, type InvoiceData, type InvoiceDocType, type InvoiceLine, type PaymentMethod, type VatKey } from "@/lib/tms/kinds";
import { addPaymentTo, getOfKind, linkOrders, removePaymentFrom, seriesDocOf } from "./lib";
import { efacturaFor } from "./shared";
import { assertUnlocked } from "@/lib/tms/lock";

const oneOf = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T => (v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const refresh = (id?: string) => {
  revalidatePath("/admin/facturi");
  if (id) revalidatePath(`/admin/facturi/${id}`);
  revalidatePath("/admin/e-factura");
  revalidatePath("/admin/incasari");
};

type Parsed = Omit<InvoiceData, "series" | "efactura" | "paid" | "totals" | "payments" | "accountingCurrency"> & { series?: string };

async function parse(fd: FormData): Promise<{ data?: Parsed; error?: ActionState; client?: { id: string; country: string } }> {
  const { store } = await tms();
  const fieldErrors: Record<string, string> = {};
  const partnerId = req(fd, "partnerId");
  const client = partnerId ? await store.get<ClientData>(partnerId) : null;
  if (!client || client.kind !== "client") fieldErrors.partnerId = "Alege clientul.";
  const docType = oneOf(str(fd, "docType"), Object.keys(INVOICE_DOC_TYPES) as InvoiceDocType[], "invoice");
  const issueDate = str(fd, "issueDate");
  if (!isIsoDate(issueDate)) fieldErrors.issueDate = "Alege data emiterii.";
  const currency = oneOf(str(fd, "currency"), ["EUR", "RON", "USD", "GBP"] as const, "EUR") as Currency;
  const exchangeRate = currency === "RON" ? 1 : num(fd, "exchangeRate");
  if (currency !== "RON" && !(exchangeRate && exchangeRate > 0)) fieldErrors.exchangeRate = "Completează cursul valutar (RON).";
  const lines: InvoiceLine[] = rows(fd, "lines")
    .map((r) => ({
      service: rowStr(r, "service") ?? "",
      description: rowStr(r, "description"),
      unit: rowStr(r, "unit") ?? "transport",
      quantity: rowNum(r, "quantity") ?? 0,
      price: rowNum(r, "price") ?? 0,
      vatKey: oneOf(rowStr(r, "vatKey"), VAT_CODES.map((v) => v.key) as VatKey[], "S21"),
      orderId: rowStr(r, "orderId"),
    }))
    .filter((l) => l.service || l.description || l.price);
  if (!lines.length) fieldErrors.lines = "Adaugă cel puțin un rând.";
  else if (lines.some((l) => !l.service)) fieldErrors.lines = "Fiecare rând are nevoie de un serviciu.";
  else if (lines.some((l) => !l.quantity)) fieldErrors.lines = "Cantitatea nu poate fi 0.";
  if (Object.keys(fieldErrors).length || !client) return { error: { error: "Verifică câmpurile marcate.", fieldErrors } };

  const dueDays = Math.max(0, Math.round(num(fd, "dueDays") ?? 0));
  const dv = num(fd, "discountValue");
  const discount = dv && dv > 0 ? { mode: str(fd, "discountMode") === "fixed" ? ("fixed" as const) : ("percent" as const), value: dv } : undefined;
  const orderIds = [...new Set(all(fd, "orderIds"))];
  const data: Parsed = {
    docType,
    series: str(fd, "series"),
    partnerId: client.id,
    partnerName: client.data.name,
    orderIds,
    bankIbans: all(fd, "bankIbans"),
    issuedBy: str(fd, "issuedBy"),
    buyerRef: str(fd, "buyerRef"),
    contractRef: str(fd, "contractRef"),
    despatchRef: str(fd, "despatchRef"),
    issueDate: issueDate as string,
    dueDays,
    dueDate: addDays(issueDate as string, dueDays),
    currency,
    exchangeRate: exchangeRate ? round2(exchangeRate * 10000) / 10000 : undefined,
    account: str(fd, "account"),
    paymentMethod: oneOf(str(fd, "paymentMethod"), Object.keys(PAYMENT_METHODS) as PaymentMethod[], "transfer"),
    lines,
    discount,
    notes: str(fd, "notes"),
  };
  return { data, client: { id: client.id, country: client.data.address.country ?? "RO" } };
}

/** Emite o factură nouă (număr din serie) sau salvează modificările unei facturi neplătite și netrimise. */
export async function saveInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = str(fd, "id");
    const parsed = await parse(fd);
    if (!parsed.data || !parsed.client) return parsed.error ?? { error: "Date invalide." };
    const { series: _s, ...rest } = parsed.data;
    void _s;
    const totals = invoiceTotals(rest.lines, rest.discount);

    if (id) {
      const old = await getOfKind<InvoiceData>(store, id, "invoice", "Factura");
      assertUnlocked(user, "invoice", old);
      if (old.data.paid > 0 || old.status === "cancelled" || old.data.efactura === "sent" || old.data.efactura === "confirmed") return { error: "Factura nu mai poate fi editată (are plăți, e anulată sau e trimisă în e-Factura)." };
      const next: InvoiceData = { ...old.data, ...rest, discount: rest.discount, accountingCurrency: "RON", totals, efactura: old.data.efactura === "exempt" || old.data.efactura === "not_validated" ? efacturaFor(parsed.client.country, old.data.docType) : old.data.efactura };
      await store.update<InvoiceData>(id, { title: `${old.number} — ${rest.partnerName}`, data: clean(next), replaceData: true }, actor);
      await linkOrders(store, actor, id, rest.orderIds, old.data.orderIds.filter((o) => !rest.orderIds.includes(o)));
      refresh(id);
      return { ok: true, message: "Factura a fost salvată.", redirectTo: `/admin/facturi/${id}` };
    }

    const doc = seriesDocOf(rest.docType);
    const series = parsed.data.series || (await defaultSeries(store, doc));
    const number = await nextDocNumber(store, doc, series);
    const data: InvoiceData = clean({ ...rest, series, accountingCurrency: "RON" as const, totals, paid: 0, efactura: efacturaFor(parsed.client.country, rest.docType) });
    const rec = await store.insert<InvoiceData>("invoice", { number, status: "unpaid", title: `${number} — ${rest.partnerName}`, data }, actor);
    await linkOrders(store, actor, rec.id, rest.orderIds, []);
    refresh(rec.id);
    return { ok: true, message: `Factura ${number} a fost emisă.`, redirectTo: `/admin/facturi/${rec.id}` };
  });
}

export async function addInvoicePayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const inv = await getOfKind<InvoiceData>(store, id, "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    if (inv.status === "cancelled" || inv.data.docType === "proforma") return { error: "Pe această factură nu se pot înregistra încasări." };
    const date = str(fd, "date");
    if (!isIsoDate(date)) return { error: "Alege data încasării.", fieldErrors: { date: "Alege data." } };
    const amount = num(fd, "amount") ?? 0;
    const method = oneOf(str(fd, "method"), Object.keys(PAYMENT_METHODS) as PaymentMethod[], "transfer");
    const status = await addPaymentTo(store, actor, inv, "invoice", { date: date as string, amount, method, note: str(fd, "note"), receipt: fd.get("receipt") === "on" });
    refresh(id);
    return { ok: true, message: status === "paid" ? "Factura este încasată integral." : "Încasarea a fost înregistrată." };
  });
}

export async function deleteInvoicePayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    await removePaymentFrom(store, actor, inv, req(fd, "paymentId"));
    refresh(inv.id);
    return { ok: true, message: "Încasarea a fost ștearsă." };
  });
}

export async function cancelInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    if (inv.data.paid > 0) return { error: "Factura are încasări înregistrate. Șterge-le întâi sau folosește „Stornează”." };
    await store.update(inv.id, { status: "cancelled" }, actor, { action: "status", message: "Factură anulată" });
    await linkOrders(store, actor, inv.id, [], inv.data.orderIds);
    refresh(inv.id);
    return { ok: true, message: "Factura a fost anulată. Comenzile pot fi facturate din nou." };
  });
}

/** Factură storno: aceleași rânduri cu cantități negative; originalul devine „Anulată”. */
export async function stornoInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    if (inv.data.docType === "storno" || inv.data.docType === "proforma") return { error: "Acest document nu se poate storna." };
    if (inv.status === "cancelled") return { error: "Factura este deja anulată." };
    const d = inv.data;
    const lines: InvoiceLine[] = d.lines.map((l) => ({ ...l, quantity: -l.quantity }));
    if (d.discount && d.discount.value > 0) {
      const gross = d.lines.reduce((s, l) => s + round2(l.quantity * l.price), 0);
      const cut = d.discount.mode === "percent" ? round2((gross * d.discount.value) / 100) : Math.min(d.discount.value, gross);
      if (cut > 0) lines.push({ service: "Discount aplicat facturii inițiale", unit: "bucată", quantity: 1, price: cut, vatKey: d.lines[0]?.vatKey ?? "S21" });
    }
    const series = d.series || (await defaultSeries(store, "invoice"));
    const doc = seriesDocOf("storno");
    const number = await nextDocNumber(store, doc, d.docType === "invoice" ? series : await defaultSeries(store, doc));
    const country = (await store.get<ClientData>(d.partnerId))?.data.address.country ?? "RO";
    const date = today();
    const storno: InvoiceData = clean({
      ...d,
      docType: "storno" as const,
      series: number.replace(/-\d+$/, ""),
      lines,
      discount: undefined,
      stornoOf: inv.id,
      orderIds: [],
      issueDate: date,
      dueDays: 0,
      dueDate: date,
      sentDate: undefined,
      awb: undefined,
      efactura: efacturaFor(country),
      efacturaIndex: undefined,
      totals: invoiceTotals(lines),
      paid: 0,
      payments: undefined,
      notes: `Storno la factura ${inv.number}${d.notes ? `\n${d.notes}` : ""}`,
    });
    const rec = await store.insert<InvoiceData>("invoice", { number, status: "unpaid", title: `${number} — ${d.partnerName}`, data: storno }, actor, `Storno la ${inv.number}`);
    await store.update(inv.id, { status: "cancelled" }, actor, { action: "status", message: `Stornată prin ${number}` });
    await linkOrders(store, actor, inv.id, [], d.orderIds);
    refresh(inv.id);
    return { ok: true, message: `Factura storno ${number} a fost emisă.`, redirectTo: `/admin/facturi/${rec.id}` };
  });
}

export async function setSentDate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    const date = str(fd, "sentDate");
    if (date && !isIsoDate(date)) return { error: "Dată invalidă.", fieldErrors: { sentDate: "Dată invalidă." } };
    await store.update<InvoiceData>(inv.id, { data: { sentDate: date } }, actor, { action: "updated", message: date ? `Factura a fost expediată la ${date}` : "Data expedierii ștearsă" });
    refresh(inv.id);
    return { ok: true, message: date ? "Data expedierii a fost salvată." : "Data expedierii a fost ștearsă." };
  });
}

export async function setAwb(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    await store.update<InvoiceData>(inv.id, { data: { awb: str(fd, "awb") } }, actor);
    refresh(inv.id);
    return { ok: true, message: "AWB salvat." };
  });
}

/** Schimbare manuală a statusului e-Factura (până la integrarea cu SPV). */
export async function setEfactura(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const inv = await getOfKind<InvoiceData>(store, req(fd, "id"), "invoice", "Factura");
    assertUnlocked(user, "invoice", inv);
    const status = oneOf(str(fd, "efactura"), Object.keys(EFACTURA_STATUS) as EfacturaStatus[], inv.data.efactura);
    const index = str(fd, "efacturaIndex");
    await store.update<InvoiceData>(inv.id, { data: { efactura: status, efacturaIndex: index ?? inv.data.efacturaIndex } }, actor, { action: "status", message: `e-Factura: ${EFACTURA_STATUS[status]}` });
    refresh(inv.id);
    return { ok: true, message: "Status e-Factura actualizat." };
  });
}
