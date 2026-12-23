"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { all, clean, guard, isIsoDate, num, req, rowNum, rowStr, rows, str, type ActionState } from "@/lib/tms/forms";
import { CARRIER_INVOICE_STATUS, INVOICE_DOC_TYPES, PAYMENT_METHODS, addDays, round2, simpleTotals, type CarrierData, type CarrierInvoiceData, type Currency, type InvoiceDocType, type PaymentMethod } from "@/lib/tms/kinds";
import { assertUnlocked } from "@/lib/tms/lock";
import { addPaymentTo, getOfKind, linkOrders, removePaymentFrom, saveUpload } from "../facturi/lib";

const oneOf = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T => (v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const refresh = (id?: string) => {
  revalidatePath("/admin/facturi-transportatori");
  if (id) revalidatePath(`/admin/facturi-transportatori/${id}`);
  revalidatePath("/admin/incasari");
};

export async function saveCarrierInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = str(fd, "id");
    const fieldErrors: Record<string, string> = {};
    const partnerId = req(fd, "partnerId");
    const carrier = partnerId ? await store.get<CarrierData>(partnerId) : null;
    if (!carrier || carrier.kind !== "carrier") fieldErrors.partnerId = "Alege transportatorul.";
    const invoiceNumber = req(fd, "invoiceNumber");
    if (!invoiceNumber) fieldErrors.invoiceNumber = "Completează numărul facturii.";
    const issueDate = str(fd, "issueDate");
    const receivedDate = str(fd, "receivedDate");
    if (!isIsoDate(issueDate)) fieldErrors.issueDate = "Alege data emiterii.";
    if (!isIsoDate(receivedDate)) fieldErrors.receivedDate = "Alege data primirii.";
    const currency = oneOf(str(fd, "currency"), ["EUR", "RON", "USD", "GBP"] as const, "EUR") as Currency;
    const lines = rows(fd, "lines")
      .map((r) => ({ description: rowStr(r, "description") ?? "", unit: rowStr(r, "unit"), quantity: rowNum(r, "quantity") ?? 0, price: rowNum(r, "price") ?? 0, vatRate: rowNum(r, "vatRate") ?? 0 }))
      .filter((l) => l.description || l.price);
    if (!lines.length) fieldErrors.lines = "Adaugă cel puțin un rând.";
    if (Object.keys(fieldErrors).length || !carrier) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const dueDays = Math.max(0, Math.round(num(fd, "dueDays") ?? 0));
    const dv = num(fd, "discountValue");
    const discount = dv && dv > 0 ? { mode: str(fd, "discountMode") === "fixed" ? ("fixed" as const) : ("percent" as const), value: dv } : undefined;
    const totals = simpleTotals(lines, discount);
    const orderIds = [...new Set(all(fd, "orderIds"))];
    const rate = currency === "RON" ? 1 : num(fd, "exchangeRate");
    const base = {
      docType: oneOf(str(fd, "docType"), Object.keys(INVOICE_DOC_TYPES) as InvoiceDocType[], "invoice"),
      partnerId: carrier.id,
      partnerName: carrier.data.name,
      invoiceNumber,
      orderIds,
      paymentMethod: oneOf(str(fd, "paymentMethod"), Object.keys(PAYMENT_METHODS) as PaymentMethod[], "transfer"),
      payInEur: fd.get("payInEur") === "da",
      anafIndex: str(fd, "anafIndex"),
      issueDate: issueDate as string,
      receivedDate: receivedDate as string,
      dueDays,
      dueDate: addDays(receivedDate as string, dueDays),
      currency,
      exchangeRate: rate ? round2(rate * 10000) / 10000 : undefined,
      lines,
      discount,
      notes: str(fd, "notes"),
      totals,
    };
    const wanted = oneOf(str(fd, "status"), ["unpaid", "docs_pending", "blocked"] as const, "unpaid");
    const title = `${carrier.data.name} — ${invoiceNumber}`;
    const file = fd.get("file");

    if (id) {
      const old = await getOfKind<CarrierInvoiceData>(store, id, "carrier_invoice", "Factura");
      assertUnlocked(user, "carrier_invoice", old);
      const up = await saveUpload(store, id, file);
      const data: CarrierInvoiceData = clean({ ...old.data, ...base, discount, paid: old.data.paid, file: up ?? old.data.file });
      const status = old.data.paid > 0 ? (old.data.paid >= totals.total - 0.005 ? "paid" : "partial") : wanted;
      await store.update<CarrierInvoiceData>(id, { number: invoiceNumber, title, status, data, replaceData: true }, actor);
      await linkOrders(store, actor, id, orderIds, old.data.orderIds.filter((o) => !orderIds.includes(o)), "carrierInvoiceIds");
      refresh(id);
      return { ok: true, message: "Factura a fost salvată.", redirectTo: `/admin/facturi-transportatori/${id}` };
    }
    const data: CarrierInvoiceData = clean({ ...base, paid: 0 });
    const rec = await store.insert<CarrierInvoiceData>("carrier_invoice", { number: invoiceNumber, status: wanted, title, data }, actor);
    const up = await saveUpload(store, rec.id, file);
    if (up) await store.update<CarrierInvoiceData>(rec.id, { data: { file: up } }, actor);
    await linkOrders(store, actor, rec.id, orderIds, [], "carrierInvoiceIds");
    refresh(rec.id);
    return { ok: true, message: "Factura a fost adăugată.", redirectTo: `/admin/facturi-transportatori/${rec.id}` };
  });
}

export async function payCarrierInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<CarrierInvoiceData>(store, req(fd, "id"), "carrier_invoice", "Factura");
    assertUnlocked(user, "carrier_invoice", rec);
    const date = str(fd, "date");
    if (!isIsoDate(date)) return { error: "Alege data plății." };
    const status = await addPaymentTo(store, actor, rec, "carrier_invoice", { date: date as string, amount: num(fd, "amount") ?? 0, method: oneOf(str(fd, "method"), Object.keys(PAYMENT_METHODS) as PaymentMethod[], "transfer"), note: str(fd, "note") });
    refresh(rec.id);
    return { ok: true, message: status === "paid" ? "Factura este achitată integral." : "Plata a fost înregistrată." };
  });
}

export async function deleteCarrierPayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<CarrierInvoiceData>(store, req(fd, "id"), "carrier_invoice", "Factura");
    assertUnlocked(user, "carrier_invoice", rec);
    await removePaymentFrom(store, actor, rec, req(fd, "paymentId"));
    refresh(rec.id);
    return { ok: true, message: "Plata a fost ștearsă." };
  });
}

/** Neplătită / Documente în așteptare / Blocată la plată (doar cât timp nu există plăți). */
export async function setCarrierStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<CarrierInvoiceData>(store, req(fd, "id"), "carrier_invoice", "Factura");
    assertUnlocked(user, "carrier_invoice", rec);
    if (rec.data.paid > 0) return { error: "Factura are plăți înregistrate." };
    const status = oneOf(str(fd, "status"), ["unpaid", "docs_pending", "blocked"] as const, "unpaid");
    await store.update(rec.id, { status }, actor, { action: "status", message: CARRIER_INVOICE_STATUS[status] });
    refresh(rec.id);
    return { ok: true, message: "Status actualizat." };
  });
}

export async function uploadCarrierFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<CarrierInvoiceData>(store, req(fd, "id"), "carrier_invoice", "Factura");
    assertUnlocked(user, "carrier_invoice", rec);
    const up = await saveUpload(store, rec.id, fd.get("file"));
    if (!up) return { error: "Alege un fișier." };
    await store.update<CarrierInvoiceData>(rec.id, { data: { file: up } }, actor, { action: "file", message: up.name });
    refresh(rec.id);
    return { ok: true, message: "Documentul a fost încărcat." };
  });
}

export async function archiveCarrierInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<CarrierInvoiceData>(store, req(fd, "id"), "carrier_invoice", "Factura");
    assertUnlocked(user, "carrier_invoice", rec);
    if (rec.data.paid > 0) return { error: "Factura are plăți înregistrate. Șterge-le întâi." };
    await store.update(rec.id, { archived: true }, actor);
    await linkOrders(store, actor, rec.id, [], rec.data.orderIds, "carrierInvoiceIds");
    refresh();
    return { ok: true, redirectTo: "/admin/facturi-transportatori" };
  });
}

