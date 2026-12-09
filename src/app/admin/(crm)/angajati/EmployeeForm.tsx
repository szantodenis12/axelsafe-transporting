import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { EMPLOYEE_TYPES, type DriverData } from "@/lib/tms/kinds";
import { saveEmployee } from "./actions";

export const LICENCE_CATEGORIES = ["B", "BE", "C1", "C1E", "C", "CE", "D1", "D", "DE"];
export const EMPLOYEE_ALERT_TYPES = ["Control medical", "Aviz psihologic", "Atestat profesional (CPC)", "Certificat ADR", "Carte de identitate", "Card tahograf", "Cazier judiciar", "Fișă SSM / PSI", "Contract de muncă", "Altele"];

export function EmployeeForm({ id, data }: { id?: string; data?: Partial<DriverData> }) {
  const d = data ?? {};
  const cats = new Set(d.licence?.categories ?? []);
  const catList = [...LICENCE_CATEGORIES, ...[...cats].filter((c) => !LICENCE_CATEGORIES.includes(c))];
  return (
    <ActionForm action={saveEmployee} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Angajat">
        <Field label="Nume și prenume" name="name" required className="col-span-12 md:col-span-6">
          <input id="name" name="name" defaultValue={d.name} className="a-input" required />
          <FieldError name="name" />
        </Field>
        <Field label="Funcție" name="type" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="type" name="type" defaultValue={d.type ?? "Șofer"} className="a-select">
            <SelectOptions options={EMPLOYEE_TYPES} />
          </select>
          <FieldError name="type" />
        </Field>
        <Field label="Data angajării" name="hiredAt" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="hiredAt" name="hiredAt" type="date" defaultValue={d.hiredAt} className="a-input" />
        </Field>
        <Field label="Telefon" name="phone" className="col-span-12 sm:col-span-6">
          <input id="phone" name="phone" inputMode="tel" defaultValue={d.phone} className="a-input" />
        </Field>
        <Field label="E-mail" name="email" className="col-span-12 sm:col-span-6">
          <input id="email" name="email" type="email" defaultValue={d.email} className="a-input" />
        </Field>
        <div className="col-span-12">
          <label className="flex items-center gap-2 text-[0.9375rem] text-ink">
            <input type="checkbox" name="active" defaultChecked={d.active ?? true} className="a-check" /> Angajat activ
          </label>
        </div>
      </FormSection>

      <FormSection title="Permis de conducere">
        <Field label="Serie / număr permis" name="licNumber" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="licNumber" name="licNumber" defaultValue={d.licence?.number} className="a-input" />
        </Field>
        <Field label="Expiră la" name="licExpiry" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="licExpiry" name="licExpiry" type="date" defaultValue={d.licence?.expiry} className="a-input" />
        </Field>
        <fieldset className="col-span-12 md:col-span-5">
          <legend className="a-field-label">Categorii</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
            {catList.map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-[0.875rem] text-ink-2">
                <input type="checkbox" name="licCategories" value={c} defaultChecked={cats.has(c)} className="a-check" /> {c}
              </label>
            ))}
          </div>
        </fieldset>
      </FormSection>

      <FormSection title="Observații">
        <Field label="Observații" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={d.notes} className="a-textarea" />
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href={id ? `/admin/angajati/${id}` : "/admin/angajati"} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă angajatul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
