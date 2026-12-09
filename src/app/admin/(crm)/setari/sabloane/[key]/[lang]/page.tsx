import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, FormSection, PageHeader, Notice, Panel } from "@/components/admin/kit";
import { ActionForm, CopyText, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { TEMPLATE_KEYS, TEMPLATE_LANGS, type TemplateData, type TemplateKey } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { saveTemplate } from "../../actions";
import { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES } from "../../defaults";

export const metadata: Metadata = { title: "Editează șablon" };

export default async function EditTemplatePage({ params }: { params: Promise<{ key: string; lang: string }> }) {
  const { key, lang } = await params;
  if (!(key in TEMPLATE_KEYS) || !(lang in TEMPLATE_LANGS)) notFound();
  const k = key as TemplateKey;
  const l = lang as keyof typeof TEMPLATE_LANGS;
  const { store } = await tms();
  const { rows } = await store.list<TemplateData>("template", { where: { key: k, lang: l }, limit: 1, archived: "all" });
  const existing = rows[0]?.data;
  const fallback = l === "ro" || l === "en" ? DEFAULT_TEMPLATES[k][l] : undefined;
  const subject = existing?.subject ?? fallback?.subject ?? "";
  const body = existing?.body ?? fallback?.body ?? "";
  const isTerms = k.startsWith("terms_");

  return (
    <>
      <PageHeader
        title={TEMPLATE_KEYS[k]}
        badge={<span className="a-chip" data-on="true">{TEMPLATE_LANGS[l]}</span>}
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { href: "/admin/setari/sabloane", label: "Șabloane" }, { label: TEMPLATE_KEYS[k] }]}
      />
      {!existing ? (
        <div className="mb-6">
          <Notice tone="blue" title="Șablon nesalvat încă">
            {fallback ? "Câmpurile conțin textul implicit. Salvează pentru a-l activa." : "Scrie conținutul și salvează."}
          </Notice>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <ActionForm action={saveTemplate} className="space-y-6">
          <input type="hidden" name="key" value={k} />
          <input type="hidden" name="lang" value={l} />
          <FormSection title={isTerms ? "Termeni și condiții" : "Mesaj e-mail"}>
            {isTerms ? null : (
              <Field label="Subiect" name="subject" required className="col-span-12">
                <input id="subject" name="subject" defaultValue={subject} className="a-input" />
                <FieldError name="subject" />
              </Field>
            )}
            <Field label={isTerms ? "Clauze (câte una pe rând, numerotate)" : "Conținut"} name="body" required className="col-span-12">
              <textarea id="body" name="body" defaultValue={body} className="a-textarea" rows={isTerms ? 28 : 14} />
              <FieldError name="body" />
            </Field>
          </FormSection>
          <div className="flex items-center justify-end gap-2">
            <Link href="/admin/setari/sabloane" className="a-btn">Renunță</Link>
            <SubmitButton>Salvează șablonul</SubmitButton>
          </div>
        </ActionForm>
        <aside>
          <Panel title="Variabile" subtitle="Se înlocuiesc automat la trimitere.">
            <ul className="space-y-2">
              {TEMPLATE_VARIABLES.map((v) => (
                <li key={v.name} className="flex items-center justify-between gap-2 text-[0.8125rem]">
                  <span className="min-w-0">
                    <code className="font-mono text-ink">{v.name}</code>
                    <span className="block text-ink-3">{v.label}</span>
                  </span>
                  <CopyText text={v.name} />
                </li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>
    </>
  );
}
