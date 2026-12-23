"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, clean, guard, int, isIsoDate, num, req, str, type ActionState } from "@/lib/tms/forms";
import { CURRENCIES, type Currency, type ExpenseData, type VendorData } from "@/lib/tms/kinds";
import { readUpload } from "../flota/shared";

export async function saveExpense(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const category = req(fd, "category");
    const date = req(fd, "date");
    const amount = num(fd, "amount");
    const currency = CURRENCIES.find((c) => c === str(fd, "currency"));
    const fieldErrors: Record<string, string> = {};
    if (!category) fieldErrors.category = "Alege categoria.";
    if (!isIsoDate(date)) fieldErrors.date = "Alege data.";
    if (amount == null || amount < 0) fieldErrors.amount = "Completează suma.";
    if (!currency) fieldErrors.currency = "Alege moneda.";
    const fuel = category === "Combustibil";
    const liters = fuel ? num(fd, "liters") : undefined;
    const odometerKm = fuel ? int(fd, "odometerKm") : undefined;
    if (liters != null && liters <= 0) fieldErrors.liters = "Litrii trebuie să fie mai mari ca 0.";
    if (odometerKm != null && odometerKm <= 0) fieldErrors.odometerKm = "Kilometrajul trebuie să fie mai mare ca 0.";
    if (Object.keys(fieldErrors).length || amount == null || !currency) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const file = await readUpload(fd, "file");
    const vendorId = str(fd, "vendorId");
    const vendor = vendorId ? await store.get<VendorData>(vendorId) : null;
    const paid = bool(fd, "paid");
    const vendorName = vendor ? vendor.data.name : str(fd, "vendorName");
    const fields = {
      vendorId: vendor?.id,
      vendorName,
      category,
      expenseType: str(fd, "expenseType") === "direct" ? ("direct" as const) : ("indirect" as const),
      vehicleId: str(fd, "vehicleId"),
      driverId: str(fd, "driverId"),
      liters,
      odometerKm,
      date,
      currency: currency as Currency,
      amount,
      vatRate: num(fd, "vatRate"),
      description: str(fd, "description"),
      paid,
    };
    const title = [category, vendorName].filter(Boolean).join(" · ");
    const status = paid ? "paid" : "unpaid";
    let recId = id;
    if (id) {
      await store.update<ExpenseData>(id, { title, status, data: fields }, actor);
    } else {
      recId = (await store.insert<ExpenseData>("expense", { title, status, data: clean(fields) }, actor)).id;
    }
    if (file && recId) {
      const path = await store.uploadFile(recId, file);
      await store.update<ExpenseData>(recId, { data: { file: { path, name: file.name } } }, actor, { action: "file", message: file.name });
    }
    revalidatePath("/admin/cheltuieli");
    return { ok: true, message: id ? "Cheltuiala a fost salvată." : "Cheltuiala a fost adăugată.", redirectTo: "/admin/cheltuieli" };
  });
}

export async function archiveExpense(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/cheltuieli");
    return { ok: true, redirectTo: "/admin/cheltuieli" };
  });
}

/** Quick toggle from the list. */
export async function toggleExpensePaid(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const rec = await store.get<ExpenseData>(id);
    if (!rec || rec.kind !== "expense") throw new Error("Cheltuiala nu mai există.");
    const paid = !rec.data.paid;
    await store.update<ExpenseData>(id, { status: paid ? "paid" : "unpaid", data: { paid } }, actor);
    revalidatePath("/admin/cheltuieli");
    return { ok: true };
  });
}
