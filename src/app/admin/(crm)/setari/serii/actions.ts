"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, guard, int, req, str, type ActionState } from "@/lib/tms/forms";
import { SERIES_DOC_LABEL, TRANSPORT_TYPES, type SeriesDoc } from "@/lib/tms/kinds";
import { counterKey, getSeries, saveSetting, type SeriesDef } from "@/lib/tms/settings";

const isDoc = (v: string): v is SeriesDoc => v in SERIES_DOC_LABEL;

export async function saveSeries(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const name = req(fd, "name").toUpperCase();
    const doc = req(fd, "doc");
    const orig = str(fd, "orig"); // "doc:NAME" when editing
    const fieldErrors: Record<string, string> = {};
    if (!/^[A-Z0-9]{1,12}$/.test(name)) fieldErrors.name = "Doar litere A–Z și cifre, maxim 12 caractere.";
    if (!isDoc(doc)) fieldErrors.doc = "Alege tipul de document.";
    const next = int(fd, "nextValue");
    if (next == null || next < 1) fieldErrors.nextValue = "Numărul următor trebuie să fie cel puțin 1.";
    const pad = Math.min(6, Math.max(0, int(fd, "pad") ?? 0));
    if (Object.keys(fieldErrors).length || !isDoc(doc) || next == null) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const tt = str(fd, "transportType");
    const transportType = doc === "order" && tt && tt in TRANSPORT_TYPES ? tt : undefined;
    const list = await getSeries(store);
    const key = `${doc}:${name}`;
    if (key !== orig && list.some((s) => counterKey(s.doc, s.name) === key)) return { error: "Există deja o serie cu acest nume pentru acest tip de document.", fieldErrors: { name: "Serie existentă." } };

    const def: SeriesDef = { doc, name, ...(bool(fd, "isDefault") ? { isDefault: true } : {}), ...(transportType ? { transportType } : {}) };
    let out = orig ? list.map((s) => (counterKey(s.doc, s.name) === orig ? def : s)) : [...list, def];
    if (!out.includes(def)) out = [...out, def];
    const sameDoc = out.filter((s) => s.doc === doc);
    if (def.isDefault) out = out.map((s) => (s.doc === doc && s !== def ? { ...s, isDefault: undefined } : s));
    else if (!sameDoc.some((s) => s.isDefault)) def.isDefault = true; // every document type keeps one default

    await saveSetting(store, "series", { list: out.map((s) => ({ ...s })) }, actor);
    await store.setCounter({ series: counterKey(doc, name), prefix: `${name}-`, nextValue: next, pad });
    revalidatePath("/admin/setari/serii");
    return { ok: true, message: "Seria a fost salvată.", redirectTo: "/admin/setari/serii" };
  });
}

export async function deleteSeries(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const key = req(fd, "key");
    const list = await getSeries(store);
    const target = list.find((s) => counterKey(s.doc, s.name) === key);
    if (!target) return { error: "Seria nu mai există." };
    if (list.filter((s) => s.doc === target.doc).length <= 1) return { error: "Trebuie să rămână cel puțin o serie pentru acest tip de document." };
    let out = list.filter((s) => s !== target);
    if (target.isDefault) {
      const first = out.find((s) => s.doc === target.doc);
      out = out.map((s) => (s === first ? { ...s, isDefault: true } : s));
    }
    await saveSetting(store, "series", { list: out }, actor);
    revalidatePath("/admin/setari/serii");
    return { ok: true, message: "Seria a fost ștearsă. Contorul ei rămâne păstrat." };
  });
}
