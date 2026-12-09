"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { guard, req, str, type ActionState } from "@/lib/tms/forms";
import { TEMPLATE_KEYS, TEMPLATE_LANGS, type TemplateData, type TemplateKey } from "@/lib/tms/kinds";
import { DEFAULT_TEMPLATES } from "./defaults";

const isKey = (v: string): v is TemplateKey => v in TEMPLATE_KEYS;
const isLang = (v: string): v is keyof typeof TEMPLATE_LANGS => v in TEMPLATE_LANGS;

export async function saveTemplate(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const key = req(fd, "key");
    const lang = req(fd, "lang");
    if (!isKey(key) || !isLang(lang)) return { error: "Șablon necunoscut." };
    const body = req(fd, "body");
    if (!body) return { error: "Verifică câmpurile marcate.", fieldErrors: { body: "Conținutul nu poate fi gol." } as Record<string, string> };
    const isTerms = key.startsWith("terms_");
    const subject = isTerms ? undefined : str(fd, "subject");
    if (!isTerms && !subject) return { error: "Verifică câmpurile marcate.", fieldErrors: { subject: "Completează subiectul." } as Record<string, string> };
    const data: TemplateData = { key, lang, ...(subject ? { subject } : {}), body };
    const { rows } = await store.list("template", { where: { key, lang }, limit: 1, archived: "all" });
    if (rows[0]) await store.update<TemplateData>(rows[0].id, { title: `${key}:${lang}`, data, replaceData: true, archived: false }, actor);
    else await store.insert<TemplateData>("template", { title: `${key}:${lang}`, data }, actor);
    revalidatePath("/admin/setari/sabloane");
    return { ok: true, message: "Șablonul a fost salvat.", redirectTo: "/admin/setari/sabloane" };
  });
}

export async function generateDefaultTemplates(): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    let created = 0;
    for (const key of Object.keys(TEMPLATE_KEYS) as TemplateKey[]) {
      for (const lang of ["ro", "en"] as const) {
        const { rows } = await store.list("template", { where: { key, lang }, limit: 1, archived: "all" });
        if (rows[0]) continue;
        const tpl = DEFAULT_TEMPLATES[key][lang];
        const data: TemplateData = { key, lang, ...(tpl.subject ? { subject: tpl.subject } : {}), body: tpl.body };
        await store.insert<TemplateData>("template", { title: `${key}:${lang}`, data }, actor);
        created += 1;
      }
    }
    revalidatePath("/admin/setari/sabloane");
    return { ok: true, message: created ? `Au fost create ${created} șabloane implicite.` : "Toate șabloanele implicite există deja." };
  });
}
