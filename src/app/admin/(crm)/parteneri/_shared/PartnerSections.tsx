import type { ReactNode } from "react";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { CURRENCIES, LEAD_SOURCES, PAYMENT_TERMS_MODE, type PartnerBase } from "@/lib/tms/kinds";
import { BanksEditor, ContactsEditor, CorrespondenceFields, IdentityFields, type IdentityDefaults } from "./PartnerFormParts";

export const VAT_RATE_OPTIONS: [string, string][] = [["21", "21%"], ["11", "11%"], ["0", "0%"]];
export const RATING_OPTIONS: [string, string][] = [1, 2, 3, 4, 5].map((n) => [String(n), `${"★".repeat(n)}${"☆".repeat(5 - n)}  (${n})`]);

type D = Partial<PartnerBase>;

export function identityDefaults(d: D, prefill?: IdentityDefaults): IdentityDefaults {
  if (d.name || d.vatNumber) return { name: d.name, vatNumber: d.vatNumber, regNumber: d.regNumber, vatPayer: d.vatPayer, address: d.address };
  return prefill ?? {};
}

/** "Informații generale": identity + rating + source (+ kind specific `children`). */
export function GeneralSection({ d, prefill, children, withSource = true }: { d: D; prefill?: IdentityDefaults; children?: ReactNode; withSource?: boolean }) {
  return (
    <FormSection title="Informații generale">
      <IdentityFields defaults={identityDefaults(d, prefill)} />
      <Field label="Rating" name="rating" className="col-span-12 sm:col-span-6 md:col-span-3">
        <select id="rating" name="rating" defaultValue={d.rating ? String(d.rating) : ""} className="a-select">
          <SelectOptions options={RATING_OPTIONS} placeholder="Fără rating" />
        </select>
      </Field>
      {withSource ? (
        <Field label="Sursă" name="source" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="source" name="source" defaultValue={d.source ?? ""} className="a-select">
            <SelectOptions options={LEAD_SOURCES} placeholder="—" />
          </select>
        </Field>
      ) : null}
      {children}
    </FormSection>
  );
}

export function CorrespondenceSection({ d }: { d: D }) {
  return (
    <FormSection title="Adresă corespondență" subtitle="Completează doar dacă diferă de adresa sediului.">
      <CorrespondenceFields value={d.correspondence} />
    </FormSection>
  );
}

/** "Condiții de plată": common fields; kind specific rows go in `children`. */
export function PaymentSection({ d, children, defaultVat = 21, defaultDays = 30 }: { d: D; children?: ReactNode; defaultVat?: number; defaultDays?: number }) {
  return (
    <FormSection title="Condiții de plată">
      <Field label="Termen de plată (zile)" name="paymentTermDays" className="col-span-6 md:col-span-3">
        <input id="paymentTermDays" name="paymentTermDays" type="number" min={0} inputMode="numeric" defaultValue={d.paymentTermDays ?? defaultDays} className="a-input" />
      </Field>
      <Field label="Termen calculat" name="paymentMode" className="col-span-12 md:col-span-5">
        <select id="paymentMode" name="paymentMode" defaultValue={d.paymentMode ?? "invoicing"} className="a-select">
          <SelectOptions options={PAYMENT_TERMS_MODE} />
        </select>
      </Field>
      <Field label="TVA" name="vatRate" className="col-span-6 md:col-span-2">
        <select id="vatRate" name="vatRate" defaultValue={String(d.vatRate ?? defaultVat)} className="a-select">
          <SelectOptions options={VAT_RATE_OPTIONS} />
        </select>
      </Field>
      <Field label="Monedă" name="currency" className="col-span-6 md:col-span-2">
        <select id="currency" name="currency" defaultValue={d.currency ?? "EUR"} className="a-select">
          <SelectOptions options={CURRENCIES} />
        </select>
      </Field>
      <Field label="Nr. contract" name="contractNumber" className="col-span-12 sm:col-span-6 md:col-span-4">
        <input id="contractNumber" name="contractNumber" defaultValue={d.contractNumber} className="a-input" />
      </Field>
      <Field label="Contract valabil până la" name="contractExpiry" className="col-span-12 sm:col-span-6 md:col-span-4">
        <input id="contractExpiry" name="contractExpiry" type="date" defaultValue={d.contractExpiry} className="a-input" />
      </Field>
      {children}
    </FormSection>
  );
}

export function ContactsSection({ d }: { d: D }) {
  return (
    <FormSection title="Persoane de contact">
      <ContactsEditor initial={d.contacts} />
    </FormSection>
  );
}

export function BanksSection({ d }: { d: D }) {
  return (
    <FormSection title="Date bancare">
      <BanksEditor initial={d.banks} />
    </FormSection>
  );
}

export function NotesSection({ d, title = "Observații" }: { d: D; title?: string }) {
  return (
    <FormSection title={title}>
      <Field label="Note interne" name="notes" className="col-span-12">
        <textarea id="notes" name="notes" defaultValue={d.notes} className="a-textarea" rows={4} />
      </Field>
    </FormSection>
  );
}
