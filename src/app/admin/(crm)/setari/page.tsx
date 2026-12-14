import type { Metadata } from "next";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { Field, FormSection, PageHeader, SelectOptions } from "@/components/admin/kit";
import { COUNTRIES, VAT_CODES } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { getStampSrc } from "@/lib/tms/stamp";
import { tms } from "@/lib/tms/store";
import { saveCompany } from "./actions";
import { AnafButton, BankRows, BranchRows } from "./CompanyRepeaters";
import { SetariTabs } from "./SetariTabs";

export const metadata: Metadata = { title: "Setări companie" };

const fileHref = (p: string) => `/admin/fisiere?path=${encodeURIComponent(p)}`;

export default async function SetariPage() {
  const { store } = await tms();
  const c = await getCompany(store);
  const stampSrc = await getStampSrc(store);
  const countries = Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string]);

  return (
    <>
      <PageHeader
        title="Setări"
        subtitle="Datele firmei apar pe comenzi, facturi și documente tipărite."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Companie" }]}
      />
      <SetariTabs active="companie" />
      <ActionForm action={saveCompany} className="space-y-6">
        <FormSection title="Informații generale" subtitle="Preia automat denumirea și adresa de la ANAF pe baza CUI-ului.">
          <Field label="CUI" name="vatNumber" required className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="vatNumber" name="vatNumber" defaultValue={c.vatNumber} className="a-input" required />
            <FieldError name="vatNumber" />
          </Field>
          <AnafButton />
          <Field label="Denumire" name="name" required className="col-span-12 md:col-span-6">
            <input id="name" name="name" defaultValue={c.name} className="a-input" required />
            <FieldError name="name" />
          </Field>
          <Field label="Nr. Reg. Com." name="regNumber" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="regNumber" name="regNumber" defaultValue={c.regNumber} className="a-input" />
          </Field>
          <Field label="Capital social" name="shareCapital" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="shareCapital" name="shareCapital" defaultValue={c.shareCapital} className="a-input" placeholder="200 RON" />
          </Field>
          <Field label="Adresă (stradă, număr)" name="address.address" required className="col-span-12 md:col-span-6">
            <input id="address.address" name="address.address" defaultValue={c.address.address} className="a-input" />
            <FieldError name="address.address" />
          </Field>
          <Field label="Localitate" name="address.city" required className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="address.city" name="address.city" defaultValue={c.address.city} className="a-input" />
            <FieldError name="address.city" />
          </Field>
          <Field label="Județ" name="address.county" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="address.county" name="address.county" defaultValue={c.address.county} className="a-input" />
          </Field>
          <Field label="Cod poștal" name="address.postalCode" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="address.postalCode" name="address.postalCode" defaultValue={c.address.postalCode} className="a-input" />
          </Field>
          <Field label="Țară" name="address.country" className="col-span-12 sm:col-span-6 md:col-span-3">
            <select id="address.country" name="address.country" defaultValue={c.address.country ?? "RO"} className="a-select">
              <SelectOptions options={countries} />
            </select>
          </Field>
          <div className="col-span-12 md:col-span-6">
            <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
              <input type="checkbox" name="vatOnCollection" defaultChecked={c.vatOnCollection} className="a-check" /> TVA la încasare
            </label>
          </div>
        </FormSection>

        <FormSection title="Sucursale" subtitle="Adrese suplimentare ale companiei (opțional).">
          <BranchRows initial={c.branches ?? []} />
        </FormSection>

        <FormSection title="Date de contact">
          <Field label="E-mail" name="email" className="col-span-12 md:col-span-4">
            <input id="email" name="email" type="email" defaultValue={c.email} className="a-input" />
          </Field>
          <Field label="Telefon" name="phone" className="col-span-12 sm:col-span-6 md:col-span-4">
            <input id="phone" name="phone" defaultValue={c.phone} className="a-input" inputMode="tel" />
          </Field>
          <Field label="Website" name="website" className="col-span-12 sm:col-span-6 md:col-span-4">
            <input id="website" name="website" defaultValue={c.website} className="a-input" />
          </Field>
        </FormSection>

        <FormSection title="Corespondență și persoană de contact" subtitle="Apar pe comanda de transport către transportator.">
          <Field label="Persoană de contact" name="contactPerson" className="col-span-12 sm:col-span-6 md:col-span-6">
            <input id="contactPerson" name="contactPerson" defaultValue={c.contactPerson} className="a-input" />
          </Field>
          <Field label="Telefon persoană de contact" name="contactPhone" className="col-span-12 sm:col-span-6 md:col-span-6">
            <input id="contactPhone" name="contactPhone" defaultValue={c.contactPhone} className="a-input" inputMode="tel" />
          </Field>
          <Field label="Adresă corespondență (stradă, număr)" name="correspondence.address" className="col-span-12 md:col-span-6">
            <input id="correspondence.address" name="correspondence.address" defaultValue={c.correspondence?.address} className="a-input" />
          </Field>
          <Field label="Localitate" name="correspondence.city" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="correspondence.city" name="correspondence.city" defaultValue={c.correspondence?.city} className="a-input" />
          </Field>
          <Field label="Județ" name="correspondence.county" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="correspondence.county" name="correspondence.county" defaultValue={c.correspondence?.county} className="a-input" />
          </Field>
        </FormSection>

        <FormSection title="Date bancare" subtitle="Conturile pot fi alese pe factură.">
          <BankRows initial={c.banks} />
        </FormSection>

        <FormSection title="Logo și ștampilă" subtitle="PNG, JPG sau WebP, maxim 900 KB. Apar pe documentele tipărite.">
          <input type="hidden" name="logoPath" value={c.logoPath ?? ""} />
          <input type="hidden" name="stampPath" value={c.stampPath ?? ""} />
          <div className="col-span-12 md:col-span-6">
            <Field label="Logo" name="logo">
              <input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="a-input" />
              <FieldError name="logo" />
            </Field>
            {c.logoPath ? (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={fileHref(c.logoPath)} alt="Logo curent" className="max-h-20 max-w-[200px] rounded-lg border border-line bg-white object-contain p-2" />
                <label className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
                  <input type="checkbox" name="logoRemove" className="a-check" /> Șterge logo
                </label>
              </div>
            ) : null}
          </div>
          <div className="col-span-12 md:col-span-6">
            <Field label="Ștampila și semnătura folosite pe comenzi și facturi" name="stamp">
              <input id="stamp" name="stamp" type="file" accept="image/png,image/jpeg,image/webp" className="a-input" />
              <FieldError name="stamp" />
            </Field>
            {stampSrc ? (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={stampSrc} alt="Ștampila și semnătura curente" className="max-h-24 max-w-[220px] rounded-lg border border-line bg-white object-contain p-2" />
                {c.stampPath ? (
                  <label className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
                    <input type="checkbox" name="stampRemove" className="a-check" /> Șterge ștampila încărcată
                  </label>
                ) : (
                  <span className="text-[0.8125rem] text-ink-3">Imaginea implicită a platformei. Încărcarea unui fișier o înlocuiește.</span>
                )}
              </div>
            ) : null}
          </div>
        </FormSection>

        <FormSection title="Implicite pentru facturi">
          <Field label="Cotă TVA implicită" name="defaultVatKey" className="col-span-12 sm:col-span-6 md:col-span-4">
            <select id="defaultVatKey" name="defaultVatKey" defaultValue={c.defaultVatKey ?? "S21"} className="a-select">
              <SelectOptions options={VAT_CODES.map((v) => [v.key, v.label] as [string, string])} />
            </select>
          </Field>
          <Field label="Termen de plată implicit (zile)" name="defaultPaymentTermDays" className="col-span-12 sm:col-span-6 md:col-span-4">
            <input id="defaultPaymentTermDays" name="defaultPaymentTermDays" inputMode="numeric" defaultValue={c.defaultPaymentTermDays ?? 30} className="a-input" />
          </Field>
          <Field label="Culoare factură" name="invoiceColor" hint="Cod hexazecimal, ex. #1f4e79" className="col-span-12 sm:col-span-6 md:col-span-4">
            <input id="invoiceColor" name="invoiceColor" defaultValue={c.invoiceColor} className="a-input font-mono" placeholder="#1f4e79" />
            <FieldError name="invoiceColor" />
          </Field>
          <Field label="Observații pe factură" name="invoiceNotes" className="col-span-12">
            <textarea id="invoiceNotes" name="invoiceNotes" defaultValue={c.invoiceNotes} className="a-textarea" rows={3} />
          </Field>
        </FormSection>

        <div className="flex justify-end">
          <SubmitButton>Salvează setările</SubmitButton>
        </div>
      </ActionForm>
    </>
  );
}
