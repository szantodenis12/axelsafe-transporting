import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { COUNTRIES, type CustomsData } from "@/lib/tms/kinds";
import { saveCustoms } from "./actions";

export function CustomsForm({ id, data }: { id?: string; data?: Partial<CustomsData> }) {
  const d = data ?? {};
  return (
    <ActionForm action={saveCustoms} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Punct vamal">
        <Field label="Denumire" name="name" required className="col-span-12 md:col-span-6">
          <input id="name" name="name" defaultValue={d.name} className="a-input" required />
          <FieldError name="name" />
        </Field>
        <Field label="Cod" name="code" hint="Codul biroului vamal, dacă îl ai (ex. RO12345)." className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="code" name="code" defaultValue={d.code} className="a-input" />
        </Field>
        <Field label="Program" name="schedule" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="schedule" name="schedule" defaultValue={d.schedule} className="a-input" placeholder="L–V 08:00–16:00" />
        </Field>
        <Field label="Adresă" name="address" required className="col-span-12 md:col-span-6">
          <input id="address" name="address" defaultValue={d.address} className="a-input" required />
          <FieldError name="address" />
        </Field>
        <Field label="Localitate" name="city" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="city" name="city" defaultValue={d.city} className="a-input" />
        </Field>
        <Field label="Cod poștal" name="postalCode" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="postalCode" name="postalCode" defaultValue={d.postalCode} className="a-input" />
        </Field>
        <Field label="Țară" name="country" className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="country" name="country" defaultValue={d.country ?? "RO"} className="a-select">
            <SelectOptions options={Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string])} />
          </select>
        </Field>
        <Field label="Telefon" name="phone" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="phone" name="phone" defaultValue={d.phone} className="a-input" inputMode="tel" />
        </Field>
        <Field label="E-mail" name="email" className="col-span-12 md:col-span-4">
          <input id="email" name="email" type="email" defaultValue={d.email} className="a-input" />
          <FieldError name="email" />
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href="/admin/puncte-vamale" className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă punctul vamal"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
