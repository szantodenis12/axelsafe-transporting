import Link from "next/link";
import { Field, FormSection } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { CARRIER_INVOICE_STATUS, INVOICE_DOC_TYPES, PAYMENT_METHODS, type CarrierInvoiceData, type Currency } from "@/lib/tms/kinds";
import { CurrencyAndLines, DueFields, type SimpleLine } from "../facturi/fields";
import { CarrierPicker, type CarrierOpt, type CarrierOrderOpt } from "./CarrierPicker";
import { saveCarrierInvoice } from "./actions";

export type CarrierFormValues = {
  id?: string;
  status: string;
  docType: CarrierInvoiceData["docType"];
  invoiceNumber: string;
  partnerId: string;
  orderIds: string[];
  paymentMethod: CarrierInvoiceData["paymentMethod"];
  payInEur: boolean;
  anafIndex: string;
  issueDate: string;
  receivedDate: string;
  dueDays: number;
  currency: Currency;
  exchangeRate: string;
  lines: SimpleLine[];
  discount?: { mode: "percent" | "fixed"; value: number };
  notes: string;
  locked?: boolean;
};

export function CarrierInvoiceForm({ values, carriers, orders }: { values: CarrierFormValues; carriers: CarrierOpt[]; orders: CarrierOrderOpt[] }) {
  const isEdit = !!values.id;
  const docTypes = ["invoice", "storno", "advance", "self"] as const;
  return (
    <ActionForm action={saveCarrierInvoice} className="space-y-6">
      {isEdit ? <input type="hidden" name="id" value={values.id} /> : null}
      <FormSection title="Factura primită">
        <Field label="Tip document" name="docType" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="docType" name="docType" defaultValue={values.docType} className="a-select">
            {docTypes.map((k) => <option key={k} value={k}>{INVOICE_DOC_TYPES[k]}</option>)}
          </select>
        </Field>
        <Field label="Serie / număr factură" name="invoiceNumber" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="invoiceNumber" name="invoiceNumber" defaultValue={values.invoiceNumber} className="a-input" required />
          <FieldError name="invoiceNumber" />
        </Field>
        <Field label="Modalitate de plată" name="paymentMethod" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="paymentMethod" name="paymentMethod" defaultValue={values.paymentMethod} className="a-select">
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Status" name="status" className="col-span-12 sm:col-span-6 md:col-span-3">
          {values.locked ? (
            <input id="status" className="a-input" value={CARRIER_INVOICE_STATUS[values.status as keyof typeof CARRIER_INVOICE_STATUS] ?? values.status} readOnly />
          ) : (
            <select id="status" name="status" defaultValue={values.status} className="a-select">
              <option value="unpaid">{CARRIER_INVOICE_STATUS.unpaid}</option>
              <option value="docs_pending">{CARRIER_INVOICE_STATUS.docs_pending}</option>
              <option value="blocked">{CARRIER_INVOICE_STATUS.blocked}</option>
            </select>
          )}
        </Field>
        <CarrierPicker carriers={carriers} orders={orders} partnerId={values.partnerId} orderIds={values.orderIds} />
        <Field label="Plată în EUR" name="payInEur" className="col-span-6 md:col-span-3">
          <select id="payInEur" name="payInEur" defaultValue={values.payInEur ? "da" : "nu"} className="a-select">
            <option value="nu">NU</option>
            <option value="da">DA</option>
          </select>
        </Field>
        <Field label="Index ANAF (SPV)" name="anafIndex" className="col-span-6 md:col-span-3">
          <input id="anafIndex" name="anafIndex" defaultValue={values.anafIndex} className="a-input" />
        </Field>
        <Field label="Dată emitere" name="issueDate" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="issueDate" name="issueDate" type="date" defaultValue={values.issueDate} className="a-input" required />
          <FieldError name="issueDate" />
        </Field>
        <DueFields baseName="receivedDate" baseLabel="Dată primire" defaultBase={values.receivedDate} defaultDays={values.dueDays} />
      </FormSection>

      <FormSection title="Valută și rânduri" subtitle="Scadența se calculează de la data primirii.">
        <CurrencyAndLines defaultCurrency={values.currency} defaultRate={values.exchangeRate} dateName="issueDate" lines={values.lines} withUnit discount={values.discount} />
      </FormSection>

      <FormSection title="Document și note">
        <Field label="Încarcă factura (PDF / XML)" name="file" className="col-span-12 md:col-span-6" hint="Maxim 20 MB. Poți încărca și mai târziu din pagina facturii.">
          <input id="file" name="file" type="file" accept=".pdf,.xml,.jpg,.jpeg,.png,.webp,.heic" className="a-input" />
        </Field>
        <Field label="Note" name="notes" className="col-span-12 md:col-span-6">
          <textarea id="notes" name="notes" rows={2} defaultValue={values.notes} className="a-textarea" />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={isEdit ? `/admin/facturi-transportatori/${values.id}` : "/admin/facturi-transportatori"} className="a-btn">Renunță</Link>
        <SubmitButton>{isEdit ? "Salvează modificările" : "Adaugă factura"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
