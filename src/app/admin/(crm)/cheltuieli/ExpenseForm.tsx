import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { CURRENCIES, type ExpenseData } from "@/lib/tms/kinds";
import { today } from "@/lib/tms/kinds";
import { saveExpense } from "./actions";

type Opt = { id: string; name: string };

export function ExpenseForm({ id, data, vendors, vehicles, drivers, categories }: { id?: string; data?: Partial<ExpenseData>; vendors: Opt[]; vehicles: Opt[]; drivers: Opt[]; categories: string[] }) {
  const d = data ?? {};
  const cats = d.category && !categories.includes(d.category) ? [d.category, ...categories] : categories;
  return (
    <ActionForm action={saveExpense} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Cheltuială">
        <Field label="Categorie" name="category" required className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="category" name="category" defaultValue={d.category ?? ""} className="a-select">
            <SelectOptions options={cats} placeholder="— alege —" />
          </select>
          <FieldError name="category" />
        </Field>
        <Field label="Tip cheltuială" name="expenseType" className="col-span-12 sm:col-span-6 md:col-span-4" hint="Directă = legată de un vehicul / o cursă.">
          <select id="expenseType" name="expenseType" defaultValue={d.expenseType ?? "indirect"} className="a-select">
            <SelectOptions options={{ direct: "Directă", indirect: "Indirectă" }} />
          </select>
        </Field>
        <Field label="Data" name="date" required className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="date" name="date" type="date" defaultValue={d.date ?? today()} className="a-input" required />
          <FieldError name="date" />
        </Field>
        <Field label="Furnizor (din listă)" name="vendorId" className="col-span-12 md:col-span-6">
          <select id="vendorId" name="vendorId" defaultValue={d.vendorId ?? ""} className="a-select">
            <option value="">— fără / scriu manual —</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Furnizor (text liber)" name="vendorName" className="col-span-12 md:col-span-6" hint="Folosit doar dacă nu alegi un furnizor din listă.">
          <input id="vendorName" name="vendorName" defaultValue={d.vendorId ? "" : d.vendorName} className="a-input" />
        </Field>
        <Field label="Vehicul" name="vehicleId" className="col-span-12 sm:col-span-6">
          <select id="vehicleId" name="vehicleId" defaultValue={d.vehicleId ?? ""} className="a-select">
            <option value="">— niciunul —</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Șofer" name="driverId" className="col-span-12 sm:col-span-6">
          <select id="driverId" name="driverId" defaultValue={d.driverId ?? ""} className="a-select">
            <option value="">— niciunul —</option>
            {drivers.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sumă" name="amount" required className="col-span-6 md:col-span-3">
          <input id="amount" name="amount" inputMode="decimal" defaultValue={d.amount} className="a-input" required />
          <FieldError name="amount" />
        </Field>
        <Field label="Monedă" name="currency" required className="col-span-6 md:col-span-3">
          <select id="currency" name="currency" defaultValue={d.currency ?? "RON"} className="a-select">
            <SelectOptions options={[...CURRENCIES]} />
          </select>
          <FieldError name="currency" />
        </Field>
        <Field label="TVA (%)" name="vatRate" className="col-span-6 md:col-span-3">
          <input id="vatRate" name="vatRate" inputMode="decimal" defaultValue={d.vatRate} className="a-input" placeholder="21" />
        </Field>
        <div className="col-span-6 flex items-end md:col-span-3">
          <label className="flex h-[38px] items-center gap-2 text-[0.9375rem] text-ink">
            <input type="checkbox" name="paid" defaultChecked={!!d.paid} className="a-check" /> Plătită
          </label>
        </div>
        <Field label="Descriere" name="description" className="col-span-12">
          <textarea id="description" name="description" defaultValue={d.description} className="a-textarea" />
        </Field>
        <Field label="Document (factură / bon)" name="file" className="col-span-12" hint="PDF, JPG, PNG, WEBP, HEIC sau XML, maximum 20 MB.">
          <input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xml" className="a-input" />
          {d.file ? (
            <a href={`/admin/fisiere?path=${encodeURIComponent(d.file.path)}`} target="_blank" rel="noreferrer" className="row-link mt-2 inline-flex items-center gap-1.5 text-[0.875rem]">
              Document curent: {d.file.name} <ExternalLink size={12} aria-hidden />
            </a>
          ) : null}
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href="/admin/cheltuieli" className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă cheltuiala"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
