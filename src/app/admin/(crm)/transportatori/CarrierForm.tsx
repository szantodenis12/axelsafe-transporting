import Link from "next/link";
import { Field, FormSection } from "@/components/admin/kit";
import { ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { COUNTRIES, FLEET_FEATURES, FLEET_TYPES, type CarrierData } from "@/lib/tms/kinds";
import type { IdentityDefaults } from "../parteneri/_shared/PartnerFormParts";
import { BanksSection, ContactsSection, CorrespondenceSection, GeneralSection, NotesSection, PaymentSection } from "../parteneri/_shared/PartnerSections";
import { saveCarrier } from "./actions";

function CheckGroup({ name, options, selected }: { name: string; options: [string, string][]; selected?: string[] }) {
  return (
    <div className="col-span-12 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
      {options.map(([v, l]) => (
        <label key={v} className="flex items-center gap-2 text-[0.875rem] text-ink-2">
          <input type="checkbox" name={name} value={v} defaultChecked={selected?.includes(v)} className="a-check" />
          {l}
        </label>
      ))}
    </div>
  );
}

export function CarrierForm({ id, data, prefill }: { id?: string; data?: Partial<CarrierData>; prefill?: IdentityDefaults }) {
  const d: Partial<CarrierData> = data ?? {};
  return (
    <ActionForm action={saveCarrier} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <GeneralSection d={d} prefill={prefill}>
        <div className="col-span-12 md:col-span-6">
          <label className="flex items-center gap-2 pb-2 text-[0.875rem] text-ink-2">
            <input type="checkbox" name="isOwnCompany" defaultChecked={d.isOwnCompany} className="a-check" />
            Este propria firmă (flotă proprie)
          </label>
          <p className="a-field-hint">Se folosește la comenzile executate cu vehicule proprii.</p>
        </div>
      </GeneralSection>
      <CorrespondenceSection d={d} />
      <FormSection title="Tipuri de flotă">
        <CheckGroup name="fleetTypes" options={FLEET_TYPES.map((t) => [t, t])} selected={d.fleetTypes} />
      </FormSection>
      <FormSection title="Caracteristici">
        <CheckGroup name="features" options={FLEET_FEATURES.map((t) => [t, t])} selected={d.features} />
      </FormSection>
      <FormSection title="Țări frecventate">
        <CheckGroup name="countries" options={Object.entries(COUNTRIES)} selected={d.countries} />
      </FormSection>
      <PaymentSection d={d} defaultVat={21} defaultDays={60} />
      <FormSection title="Asigurare CMR și licență">
        <Field label="Asigurator" name="cmr.insurer" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="cmr.insurer" name="cmr.insurer" defaultValue={d.cmrInsurance?.insurer} className="a-input" />
        </Field>
        <Field label="Nr. poliță" name="cmr.policy" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="cmr.policy" name="cmr.policy" defaultValue={d.cmrInsurance?.policy} className="a-input" />
        </Field>
        <Field label="Suma asigurată" name="cmr.amount" className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="cmr.amount" name="cmr.amount" defaultValue={d.cmrInsurance?.amount} inputMode="decimal" className="a-input" />
        </Field>
        <Field label="Asigurare valabilă până la" name="cmr.expiry" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="cmr.expiry" name="cmr.expiry" type="date" defaultValue={d.cmrInsurance?.expiry} className="a-input" />
        </Field>
        <Field label="Nr. licență de transport" name="licenceNumber" className="col-span-12 sm:col-span-6 md:col-span-6">
          <input id="licenceNumber" name="licenceNumber" defaultValue={d.licenceNumber} className="a-input" />
        </Field>
        <Field label="Licență valabilă până la" name="licenceExpiry" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="licenceExpiry" name="licenceExpiry" type="date" defaultValue={d.licenceExpiry} className="a-input" />
        </Field>
      </FormSection>
      <ContactsSection d={d} />
      <BanksSection d={d} />
      <NotesSection d={d} />
      <div className="flex items-center justify-end gap-2">
        <Link href={id ? `/admin/transportatori/${id}` : "/admin/transportatori"} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă transportatorul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
