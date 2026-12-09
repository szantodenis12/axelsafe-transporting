import type { Metadata } from "next";
import { Field, FormSection, PageHeader } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { getNomenclatures } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import type { Nomenclatures } from "@/lib/tms/kinds";
import { SetariTabs } from "../SetariTabs";
import { saveNomenclatures } from "./actions";

export const metadata: Metadata = { title: "Nomenclatoare" };

const LISTS: { key: keyof Nomenclatures; label: string; hint: string }[] = [
  { key: "cargoTypes", label: "Comenzi: tip marfă", hint: "Apare în lista de alegere de pe comenzi și cotații." },
  { key: "packaging", label: "Comenzi: ambalaj", hint: "Paleți, colete, cutii etc." },
  { key: "invoiceServices", label: "Facturi: descriere serviciu / produse", hint: "Propuneri pentru linia de factură." },
  { key: "expenseCategories", label: "Cheltuieli: categorie", hint: "Categoriile pentru cheltuieli și facturi furnizori." },
];

export default async function NomenclatoarePage() {
  const { store } = await tms();
  const n = await getNomenclatures(store);
  return (
    <>
      <PageHeader
        title="Nomenclatoare"
        subtitle="Listele de valori folosite în formulare. Scrie câte o valoare pe rând."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Nomenclatoare" }]}
      />
      <SetariTabs active="nomenclatoare" />
      <ActionForm action={saveNomenclatures} className="space-y-6">
        <FormSection title="Liste editabile" subtitle="Valorile deja folosite în documente nu se schimbă dacă le ștergi de aici.">
          {LISTS.map((l) => (
            <Field key={l.key} label={l.label} name={l.key} hint={`${l.hint} (${n[l.key].length} valori)`} className="col-span-12 md:col-span-6">
              <textarea id={l.key} name={l.key} defaultValue={n[l.key].join("\n")} rows={10} className="a-textarea" spellCheck={false} />
              <FieldError name={l.key} />
            </Field>
          ))}
        </FormSection>
        <div className="flex justify-end">
          <SubmitButton>Salvează nomenclatoarele</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
