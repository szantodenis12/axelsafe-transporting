import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { CURRENCIES, INCIDENT_STATUS, INCIDENT_TYPES, today, type IncidentData } from "@/lib/tms/kinds";
import { saveIncident } from "./actions";
import { PartnerPicker, type PartnerOptions } from "./PartnerPicker";

export function IncidentForm({ id, number, status, data, partners, orders }: { id?: string; number?: string; status?: string; data?: Partial<IncidentData>; partners: PartnerOptions; orders: { id: string; label: string }[] }) {
  const d = data ?? {};
  const orderList = d.orderId && !orders.some((o) => o.id === d.orderId) ? [{ id: d.orderId, label: "Comandă (în afara ultimelor 200)" }, ...orders] : orders;
  return (
    <ActionForm action={saveIncident} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Incident">
        <Field label="Număr" name="number" className="col-span-12 sm:col-span-6 md:col-span-3" hint={id ? undefined : "Se atribuie automat la salvare."}>
          <input id="number" value={number ?? "INC-…"} readOnly className="a-input" aria-readonly />
        </Field>
        <Field label="Data" name="date" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="date" name="date" type="date" defaultValue={d.date ?? today()} className="a-input" required />
          <FieldError name="date" />
        </Field>
        <Field label="Tip incident" name="type" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="type" name="type" defaultValue={d.type ?? "transport"} className="a-select">
            <SelectOptions options={INCIDENT_TYPES} />
          </select>
          <FieldError name="type" />
        </Field>
        <Field label="Status" name="status" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="status" name="status" defaultValue={status ?? "active"} className="a-select">
            <SelectOptions options={INCIDENT_STATUS} />
          </select>
          <FieldError name="status" />
        </Field>
        <PartnerPicker options={partners} kind={d.partnerKind} partnerId={d.partnerId} />
        <Field label="Comandă" name="orderId" className="col-span-12 md:col-span-4" hint="Ultimele 200 de comenzi.">
          <select id="orderId" name="orderId" defaultValue={d.orderId ?? ""} className="a-select">
            <option value="">— fără comandă —</option>
            {orderList.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cost / pagubă" name="cost" className="col-span-8 sm:col-span-6 md:col-span-3">
          <input id="cost" name="cost" inputMode="decimal" defaultValue={d.cost} className="a-input" />
        </Field>
        <Field label="Monedă" name="currency" className="col-span-4 sm:col-span-6 md:col-span-2">
          <select id="currency" name="currency" defaultValue={d.currency ?? "EUR"} className="a-select">
            <SelectOptions options={[...CURRENCIES]} />
          </select>
        </Field>
        <Field label="Descriere" name="description" className="col-span-12">
          <textarea id="description" name="description" defaultValue={d.description} className="a-textarea" rows={5} />
        </Field>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href="/admin/incidente" className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Înregistrează incidentul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
