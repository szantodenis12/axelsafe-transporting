import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { COUNTRIES, type LocationData } from "@/lib/tms/kinds";
import { saveLocation } from "./actions";

/** Server component rendering a client <ActionForm> bound to the server action. */
export function LocationForm({ id, data }: { id?: string; data?: Partial<LocationData> }) {
  const d = data ?? {};
  return (
    <ActionForm action={saveLocation} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Locație">
        <Field label="Companie / Centru logistic" name="company" className="col-span-12 md:col-span-6">
          <input id="company" name="company" defaultValue={d.company} className="a-input" />
        </Field>
        <Field label="Persoană de contact" name="contact" className="col-span-12 md:col-span-3">
          <input id="contact" name="contact" defaultValue={d.contact} className="a-input" />
        </Field>
        <Field label="Telefon" name="phone" className="col-span-12 md:col-span-3">
          <input id="phone" name="phone" defaultValue={d.phone} className="a-input" inputMode="tel" />
        </Field>
        <Field label="Adresă (stradă, număr)" name="address" required className="col-span-12 md:col-span-6">
          <input id="address" name="address" defaultValue={d.address} className="a-input" required />
          <FieldError name="address" />
        </Field>
        <Field label="Localitate" name="city" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="city" name="city" defaultValue={d.city} className="a-input" required />
          <FieldError name="city" />
        </Field>
        <Field label="Cod poștal" name="postalCode" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="postalCode" name="postalCode" defaultValue={d.postalCode} className="a-input" />
        </Field>
        <Field label="Țară" name="country" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="country" name="country" defaultValue={d.country ?? "RO"} className="a-select">
            <SelectOptions options={Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string])} />
          </select>
          <FieldError name="country" />
        </Field>
        <Field label="Coordonate GPS" name="gps" hint="lat, lon — ex. 46.7712, 24.6996" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="gps" name="gps" defaultValue={d.gps} className="a-input" />
        </Field>
        <Field label="Program încărcare / descărcare" name="hours" className="col-span-12 md:col-span-6">
          <input id="hours" name="hours" defaultValue={d.hours} className="a-input" placeholder="L–V 07:00–15:00" />
        </Field>
        <Field label="Observații" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={d.notes} className="a-textarea" />
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href="/admin/locatii" className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă locația"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
