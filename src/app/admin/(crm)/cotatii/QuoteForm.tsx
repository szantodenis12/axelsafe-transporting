"use client";

import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, AddRowButton, FieldError, RemoveRowButton, SubmitButton, useRepeater } from "@/components/admin/kit/client";
import { isoToLocalInput } from "../comenzi/_components/time";
import { CargoEditor, StopsEditor } from "../comenzi/_components/Editors";
import { numStr, type FormOptions } from "../comenzi/_components/shared";
import { CURRENCIES, LEAD_SOURCES, QUOTE_STATUS, TRANSPORT_TYPES, type QuoteData } from "@/lib/tms/kinds";
import { saveQuote } from "./actions";

type Exchange = NonNullable<QuoteData["exchanges"]>[number];

export function QuoteForm({ id, number, numberPreview, status, initial, options, forwarderId, leadId, cancelHref }: { id?: string; number?: string; numberPreview?: string; status: string; initial: QuoteData; options: FormOptions; forwarderId?: string; leadId?: string; cancelHref: string }) {
  const ex = useRepeater<Exchange>(initial.exchanges ?? [], () => ({ name: "" }));
  return (
    <ActionForm action={saveQuote} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {leadId ? <input type="hidden" name="leadId" value={leadId} /> : null}
      {forwarderId ? <input type="hidden" name="forwarderId" value={forwarderId} /> : null}
      <FormSection title="Informații generale">
        <Field label="Dată" name="date" required className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="date" name="date" type="date" defaultValue={initial.date} className="a-input" />
          <FieldError name="date" />
        </Field>
        <Field label="Număr" className="col-span-12 sm:col-span-6 md:col-span-2" hint={id ? undefined : "Se rezervă la salvare."}>
          <div className="a-input flex items-center font-mono text-ink-2">{id ? number : numberPreview ?? "—"}</div>
        </Field>
        <Field label="Client" name="clientId" className="col-span-12 md:col-span-4" hint="Alege un client existent sau scrie mai jos un prospect.">
          <select id="clientId" name="clientId" defaultValue={initial.clientId ?? ""} className="a-select">
            <option value="">— prospect / alt client —</option>
            {options.clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.blocked ? " (blocat)" : ""}
              </option>
            ))}
          </select>
          <FieldError name="clientId" />
        </Field>
        <Field label="Nume client / prospect" name="clientName" className="col-span-12 md:col-span-4">
          <input id="clientName" name="clientName" defaultValue={initial.clientName} className="a-input" placeholder="Firmă sau persoană" />
          <FieldError name="clientName" />
        </Field>
        <Field label="Tip transport" name="transportType" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="transportType" name="transportType" defaultValue={initial.transportType} className="a-select">
            <SelectOptions options={TRANSPORT_TYPES} />
          </select>
        </Field>
        <Field label="Status" name="status" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="status" name="status" defaultValue={status} className="a-select">
            <SelectOptions options={QUOTE_STATUS} />
          </select>
        </Field>
        <Field label="Sursă" name="source" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="source" name="source" defaultValue={initial.source ?? ""} className="a-select">
            <SelectOptions options={LEAD_SOURCES} placeholder="—" />
          </select>
        </Field>
        <Field label="Oră primire cerere" name="receivedAt" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="receivedAt" name="receivedAt" type="datetime-local" defaultValue={isoToLocalInput(initial.receivedAt)} className="a-input" />
        </Field>
        <Field label="Buget client" name="budget" className="col-span-6 md:col-span-3">
          <input id="budget" name="budget" defaultValue={numStr(initial.budget)} className="a-input" inputMode="decimal" />
        </Field>
        <Field label="Preț ofertat" name="offeredPrice" className="col-span-6 md:col-span-3">
          <input id="offeredPrice" name="offeredPrice" defaultValue={numStr(initial.offeredPrice)} className="a-input" inputMode="decimal" />
        </Field>
        <Field label="Monedă" name="currency" className="col-span-6 md:col-span-2">
          <select id="currency" name="currency" defaultValue={initial.currency} className="a-select">
            <SelectOptions options={CURRENCIES} />
          </select>
        </Field>
        <Field label="Forwarder" name="forwarderName" className="col-span-6 md:col-span-4">
          <input id="forwarderName" name="forwarderName" defaultValue={initial.forwarderName} className="a-input" />
        </Field>
      </FormSection>

      <CargoEditor initial={initial.cargo} cargoTypes={options.cargoTypes} packaging={options.packaging} />
      <StopsEditor kind="load" initial={initial.stops} locations={options.locations} customs={options.customs} />
      <StopsEditor kind="unload" initial={initial.stops} locations={options.locations} customs={options.customs} />

      <FormSection title="Schimburi de mesaje / negociere" subtitle="Ce ați discutat cu clientul, în ordine." actions={<AddRowButton onClick={() => ex.add()}>Adaugă rând</AddRowButton>}>
        {ex.items.map((it, i) => (
          <div key={it.key} className="col-span-12 grid grid-cols-12 items-end gap-3">
            <Field label="Dată" name={`exchanges.${i}.date`} className="col-span-6 md:col-span-2">
              <input id={`exchanges.${i}.date`} name={`exchanges.${i}.date`} type="date" defaultValue={it.value.date} className="a-input" />
            </Field>
            <Field label="Oră" name={`exchanges.${i}.time`} className="col-span-6 md:col-span-2">
              <input id={`exchanges.${i}.time`} name={`exchanges.${i}.time`} type="time" defaultValue={it.value.time} className="a-input" />
            </Field>
            <Field label="Mesaj / ofertă" name={`exchanges.${i}.name`} className="col-span-10 md:col-span-7">
              <input id={`exchanges.${i}.name`} name={`exchanges.${i}.name`} defaultValue={it.value.name} className="a-input" />
            </Field>
            <div className="col-span-2 md:col-span-1">
              <RemoveRowButton onClick={() => ex.remove(it.key)} />
            </div>
          </div>
        ))}
      </FormSection>

      <FormSection title="Note">
        <Field label="Note personale" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={initial.notes} className="a-textarea" rows={3} />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă cotația"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
