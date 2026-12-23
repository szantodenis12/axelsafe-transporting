import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import type { Currency } from "@/lib/tms/kinds";
import { CurrencyAndLines, DueFields, type SimpleLine } from "../facturi/fields";
import { CategoryFuelFields } from "../cheltuieli/CategoryFuelFields";
import { saveVendorInvoice } from "./actions";

export type VendorFormValues = {
  id?: string;
  invoiceNumber: string;
  partnerId: string;
  description: string;
  category: string;
  expenseType: "direct" | "indirect";
  vehicleId: string;
  liters?: string;
  odometerKm?: string;
  issueDate: string;
  dueDays: number;
  currency: Currency;
  exchangeRate: string;
  lines: SimpleLine[];
};

export function VendorInvoiceForm({ values, vendors, categories, vehicles }: { values: VendorFormValues; vendors: { id: string; name: string }[]; categories: string[]; vehicles: [string, string][] }) {
  const isEdit = !!values.id;
  return (
    <ActionForm action={saveVendorInvoice} className="space-y-6">
      {isEdit ? <input type="hidden" name="id" value={values.id} /> : null}
      <FormSection title="Factura furnizorului">
        <Field label="Număr factură" name="invoiceNumber" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="invoiceNumber" name="invoiceNumber" defaultValue={values.invoiceNumber} className="a-input" required />
          <FieldError name="invoiceNumber" />
        </Field>
        <Field label="Furnizor" name="partnerId" required className="col-span-12 sm:col-span-6 md:col-span-5">
          <select id="partnerId" name="partnerId" defaultValue={values.partnerId} className="a-select" required>
            <option value="">Alege furnizorul…</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <FieldError name="partnerId" />
        </Field>
        <CategoryFuelFields categories={categories} defaultCategory={values.category} defaultLiters={values.liters} defaultKm={values.odometerKm} categoryClass="col-span-12 sm:col-span-6 md:col-span-4" />
        <Field label="Tip cheltuială" name="expenseType" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="expenseType" name="expenseType" defaultValue={values.expenseType} className="a-select">
            <option value="indirect">Indirectă</option>
            <option value="direct">Directă</option>
          </select>
        </Field>
        <Field label="Vehicul" name="vehicleId" hint="Pentru cheltuieli pe un anumit vehicul (combustibil, service, RCA…)." className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="vehicleId" name="vehicleId" defaultValue={values.vehicleId} className="a-select">
            <SelectOptions options={vehicles} placeholder="— niciun vehicul —" />
          </select>
        </Field>
        <Field label="Descriere" name="description" className="col-span-12 md:col-span-5">
          <input id="description" name="description" defaultValue={values.description} className="a-input" />
        </Field>
        <DueFields baseName="issueDate" baseLabel="Dată emitere" defaultBase={values.issueDate} defaultDays={values.dueDays} />
      </FormSection>

      <FormSection title="Valută și rânduri">
        <CurrencyAndLines defaultCurrency={values.currency} defaultRate={values.exchangeRate} dateName="issueDate" lines={values.lines} placeholder="Serviciu / descriere" />
      </FormSection>

      <FormSection title="Document">
        <Field label="Încarcă factura (PDF / imagine / XML)" name="file" className="col-span-12 md:col-span-6" hint="Maxim 20 MB.">
          <input id="file" name="file" type="file" accept=".pdf,.xml,.jpg,.jpeg,.png,.webp,.heic" className="a-input" />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={isEdit ? `/admin/facturi-furnizori/${values.id}` : "/admin/facturi-furnizori"} className="a-btn">Renunță</Link>
        <SubmitButton>{isEdit ? "Salvează modificările" : "Adaugă factura"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
