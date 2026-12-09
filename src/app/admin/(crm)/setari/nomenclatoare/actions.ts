"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { guard, str, type ActionState } from "@/lib/tms/forms";
import { saveSetting } from "@/lib/tms/settings";
import type { Nomenclatures } from "@/lib/tms/kinds";

const lines = (v: string | undefined) => [...new Set((v ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];

export async function saveNomenclatures(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const data: Nomenclatures = {
      cargoTypes: lines(str(fd, "cargoTypes")),
      invoiceServices: lines(str(fd, "invoiceServices")),
      expenseCategories: lines(str(fd, "expenseCategories")),
      packaging: lines(str(fd, "packaging")),
    };
    const empty = (Object.keys(data) as (keyof Nomenclatures)[]).filter((k) => data[k].length === 0);
    if (empty.length) {
      const fieldErrors = Object.fromEntries(empty.map((k) => [k, "Lista nu poate fi goală."]));
      return { error: "Fiecare listă trebuie să aibă cel puțin o valoare.", fieldErrors };
    }
    await saveSetting(store, "nomenclatures", data, actor);
    revalidatePath("/admin/setari/nomenclatoare");
    return { ok: true, message: "Nomenclatoarele au fost salvate." };
  });
}
