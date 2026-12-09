import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, SubmitButton, FieldError } from "@/components/admin/kit/client";
import type { ClientData } from "@/lib/tms/kinds";
import type { IdentityDefaults } from "../parteneri/_shared/PartnerFormParts";
import { BanksSection, ContactsSection, CorrespondenceSection, GeneralSection, PaymentSection } from "../parteneri/_shared/PartnerSections";
import { saveClient } from "./actions";

const INVOICE_CONTENT: [string, string][] = [
  ["invoice", "Doar factura"],
  ["invoice_cmr", "Factura + CMR"],
  ["invoice_cmr_confirmation", "Factura + CMR + confirmarea comenzii"],
];

export function ClientForm({ id, data, prefill, series }: { id?: string; data?: Partial<ClientData>; prefill?: IdentityDefaults; series: string[] }) {
  const d: Partial<ClientData> = data ?? {};
  return (
    <ActionForm action={saveClient} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <GeneralSection d={d} prefill={prefill}>
        <div className="col-span-12 flex items-end sm:col-span-6 md:col-span-3">
          <label className="flex items-center gap-2 pb-2 text-[0.875rem] text-ink-2">
            <input type="checkbox" name="prospect" defaultChecked={d.prospect} className="a-check" />
            Prospect (client neconfirmat încă)
          </label>
        </div>
      </GeneralSection>
      <CorrespondenceSection d={d} />
      <PaymentSection d={d} defaultVat={21}>
        <div className="col-span-12 flex items-end md:col-span-4">
          <label className="flex items-center gap-2 pb-2 text-[0.875rem] text-ink-2">
            <input type="checkbox" name="insured" defaultChecked={d.insured} className="a-check" />
            Client asigurat
          </label>
        </div>
        <Field label="Suma asigurată" name="insuredAmount" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="insuredAmount" name="insuredAmount" defaultValue={d.insuredAmount} inputMode="decimal" className="a-input" />
        </Field>
        <Field label="Penalități (% / zi de întârziere)" name="penaltyPerDay" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="penaltyPerDay" name="penaltyPerDay" defaultValue={d.penaltyPerDay} inputMode="decimal" className="a-input" />
        </Field>
        <Field label="Observații asigurare" name="insuranceNotes" className="col-span-12">
          <input id="insuranceNotes" name="insuranceNotes" defaultValue={d.insuranceNotes} className="a-input" />
        </Field>
      </PaymentSection>
      <FormSection title="Acțiuni automate" subtitle="Ce se trimite și cum se facturează automat pentru acest client.">
        <Field label="Conținut factură (la trimitere)" name="invoiceContent" className="col-span-12 md:col-span-6">
          <select id="invoiceContent" name="invoiceContent" defaultValue={d.invoiceContent ?? "invoice"} className="a-select">
            <SelectOptions options={INVOICE_CONTENT} />
          </select>
        </Field>
        <Field label="Serie facturare automată" name="autoInvoiceSeries" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="autoInvoiceSeries" name="autoInvoiceSeries" defaultValue={d.autoInvoiceSeries ?? ""} className="a-select">
            <SelectOptions options={series} placeholder="Fără facturare automată" />
          </select>
        </Field>
        <div className="col-span-12 flex flex-wrap gap-x-6 gap-y-2 text-[0.875rem] text-ink-2">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="notifyOrderStatus" defaultChecked={d.notifyOrderStatus} className="a-check" />
            Notifică clientul la schimbarea statusului comenzii
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="notifyInvoice" defaultChecked={d.notifyInvoice} className="a-check" />
            Trimite factura automat pe e-mail
          </label>
        </div>
      </FormSection>
      <ContactsSection d={d} />
      <BanksSection d={d} />
      <FormSection title="Alte informații">
        <Field label="Cifră de afaceri" name="turnover" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="turnover" name="turnover" defaultValue={d.turnover} inputMode="decimal" className="a-input" />
        </Field>
        <Field label="Cod CAEN" name="caen" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="caen" name="caen" defaultValue={d.caen} className="a-input" inputMode="numeric" />
          <FieldError name="caen" />
        </Field>
        <Field label="Număr de angajați" name="employees" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="employees" name="employees" defaultValue={d.employees} inputMode="numeric" className="a-input" />
        </Field>
        <Field label="Observații" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={d.notes} className="a-textarea" rows={3} />
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href={id ? `/admin/clienti/${id}` : "/admin/clienti"} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă clientul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
