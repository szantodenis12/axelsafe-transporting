"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, int, isIsoDate, num, req, rowNum, rowStr, rows, str, type ActionState } from "@/lib/tms/forms";
import { PAYMENT_METHODS, addDays, round2, simpleTotals, type Currency, type PaymentMethod, type VendorData, type VendorInvoiceData } from "@/lib/tms/kinds";
import { assertUnlocked } from "@/lib/tms/lock";
import { addPaymentTo, getOfKind, removePaymentFrom, saveUpload } from "../facturi/lib";

const oneOf = <T extends string>(v: string | undefined, allowed: readonly T[], fallback: T): T => (v && (allowed as readonly string[]).includes(v) ? (v as T) : fallback);
const refresh = (id?: string) => {
  revalidatePath("/admin/facturi-furnizori");
  if (id) revalidatePath(`/admin/facturi-furnizori/${id}`);
  revalidatePath("/admin/incasari");
};

const positive = (n: number | undefined) => (n != null && n > 0 ? n : undefined);

export async function saveVendorInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = str(fd, "id");
    const fieldErrors: Record<string, string> = {};
    const partnerId = req(fd, "partnerId");
    const vendor = partnerId ? await store.get<VendorData>(partnerId) : null;
    if (!vendor || vendor.kind !== "vendor") fieldErrors.partnerId = "Alege furnizorul.";
    const invoiceNumber = req(fd, "invoiceNumber");
    if (!invoiceNumber) fieldErrors.invoiceNumber = "Completează numărul facturii.";
    const issueDate = str(fd, "issueDate");
    if (!isIsoDate(issueDate)) fieldErrors.issueDate = "Alege data emiterii.";
    const lines = rows(fd, "lines")
      .map((r) => ({ description: rowStr(r, "description") ?? "", quantity: rowNum(r, "quantity") ?? 0, price: rowNum(r, "price") ?? 0, vatRate: rowNum(r, "vatRate") ?? 0 }))
      .filter((l) => l.description || l.price);
    if (!lines.length) fieldErrors.lines = "Adaugă cel puțin un rând.";
    if (Object.keys(fieldErrors).length || !vendor) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const currency = oneOf(str(fd, "currency"), ["EUR", "RON", "USD", "GBP"] as const, "RON") as Currency;
    const rate = currency === "RON" ? 1 : num(fd, "exchangeRate");
    const dueDays = Math.max(0, Math.round(num(fd, "dueDays") ?? 0));
    const dv = num(fd, "discountValue");
    const discount = dv && dv > 0 ? { mode: str(fd, "discountMode") === "fixed" ? ("fixed" as const) : ("percent" as const), value: dv } : undefined;
    const totals = simpleTotals(lines, discount);
    const base = {
      partnerId: vendor.id,
      partnerName: vendor.data.name,
      invoiceNumber,
      description: str(fd, "description"),
      category: str(fd, "category") ?? "Altele",
      expenseType: str(fd, "expenseType") === "direct" ? ("direct" as const) : ("indirect" as const),
      vehicleId: str(fd, "vehicleId"),
      liters: str(fd, "category") === "Combustibil" ? positive(num(fd, "liters")) : undefined,
      odometerKm: str(fd, "category") === "Combustibil" ? positive(int(fd, "odometerKm")) : undefined,
      issueDate: issueDate as string,
      dueDate: addDays(issueDate as string, dueDays),
      currency,
      exchangeRate: rate ? round2(rate * 10000) / 10000 : undefined,
      lines,
      totals,
    };
    const title = `${vendor.data.name} — ${invoiceNumber}`;
    const file = fd.get("file");
    if (id) {
      const old = await getOfKind<VendorInvoiceData>(store, id, "vendor_invoice", "Factura");
      assertUnlocked(user, "vendor_invoice", old);
      const up = await saveUpload(store, id, file);
      const paid = old.data.paid;
      const status = paid <= 0.005 ? "unpaid" : paid >= totals.total - 0.005 ? "paid" : "partial";
      await store.update<VendorInvoiceData>(id, { number: invoiceNumber, title, status, data: clean({ ...old.data, ...base, file: up ?? old.data.file }), replaceData: true }, actor);
      refresh(id);
      return { ok: true, message: "Factura a fost salvată.", redirectTo: `/admin/facturi-furnizori/${id}` };
    }
    const rec = await store.insert<VendorInvoiceData>("vendor_invoice", { number: invoiceNumber, status: "unpaid", title, data: clean({ ...base, paid: 0 }) }, actor);
    const up = await saveUpload(store, rec.id, file);
    if (up) await store.update<VendorInvoiceData>(rec.id, { data: { file: up } }, actor);
    refresh(rec.id);
    return { ok: true, message: "Factura a fost adăugată.", redirectTo: `/admin/facturi-furnizori/${rec.id}` };
  });
}

export async function payVendorInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<VendorInvoiceData>(store, req(fd, "id"), "vendor_invoice", "Factura");
    assertUnlocked(user, "vendor_invoice", rec);
    const date = str(fd, "date");
    if (!isIsoDate(date)) return { error: "Alege data plății." };
    const status = await addPaymentTo(store, actor, rec, "vendor_invoice", { date: date as string, amount: num(fd, "amount") ?? 0, method: oneOf(str(fd, "method"), Object.keys(PAYMENT_METHODS) as PaymentMethod[], "transfer"), note: str(fd, "note") });
    refresh(rec.id);
    return { ok: true, message: status === "paid" ? "Factura este achitată integral." : "Plata a fost înregistrată." };
  });
}

export async function deleteVendorPayment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<VendorInvoiceData>(store, req(fd, "id"), "vendor_invoice", "Factura");
    assertUnlocked(user, "vendor_invoice", rec);
    await removePaymentFrom(store, actor, rec, req(fd, "paymentId"));
    refresh(rec.id);
    return { ok: true, message: "Plata a fost ștearsă." };
  });
}

export async function uploadVendorFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<VendorInvoiceData>(store, req(fd, "id"), "vendor_invoice", "Factura");
    assertUnlocked(user, "vendor_invoice", rec);
    const up = await saveUpload(store, rec.id, fd.get("file"));
    if (!up) return { error: "Alege un fișier." };
    await store.update<VendorInvoiceData>(rec.id, { data: { file: up } }, actor, { action: "file", message: up.name });
    refresh(rec.id);
    return { ok: true, message: "Documentul a fost încărcat." };
  });
}

export async function archiveVendorInvoice(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await getOfKind<VendorInvoiceData>(store, req(fd, "id"), "vendor_invoice", "Factura");
    assertUnlocked(user, "vendor_invoice", rec);
    if (rec.data.paid > 0) return { error: "Factura are plăți înregistrate. Șterge-le întâi." };
    await store.update(rec.id, { archived: true }, actor);
    refresh();
    return { ok: true, redirectTo: "/admin/facturi-furnizori" };
  });
}
