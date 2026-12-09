"use client";

import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, AddRowButton, FieldError, RemoveRowButton, SubmitButton, useRepeater } from "@/components/admin/kit/client";
import { COUNTRIES, PACKAGING, type CmrData } from "@/lib/tms/kinds";
import { numStr } from "../comenzi/_components/shared";
import { saveCmr } from "./actions";

type Good = CmrData["goods"][number];
const COUNTRY_OPTIONS = Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string]);

function Party({ prefix, title, d }: { prefix: "sender" | "consignee"; title: string; d: CmrData["sender"] }) {
  return (
    <FormSection title={title}>
      <Field label="Nume / companie" name={`${prefix}.name`} required className="col-span-12 md:col-span-5">
        <input id={`${prefix}.name`} name={`${prefix}.name`} defaultValue={d.name} className="a-input" />
        <FieldError name={`${prefix}.name`} />
      </Field>
      <Field label="Adresă" name={`${prefix}.address`} className="col-span-12 md:col-span-5">
        <input id={`${prefix}.address`} name={`${prefix}.address`} defaultValue={d.address} className="a-input" />
      </Field>
      <Field label="Țară" name={`${prefix}.country`} className="col-span-12 md:col-span-2">
        <select id={`${prefix}.country`} name={`${prefix}.country`} defaultValue={d.country ?? ""} className="a-select">
          <SelectOptions options={COUNTRY_OPTIONS} placeholder="—" />
        </select>
      </Field>
    </FormSection>
  );
}

export function CmrForm({ id, number, numberPreview, initial, cancelHref }: { id?: string; number?: string; numberPreview?: string; initial: CmrData; cancelHref: string }) {
  const goods = useRepeater<Good>(initial.goods, () => ({}));
  return (
    <ActionForm action={saveCmr} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {initial.orderId ? <input type="hidden" name="orderId" value={initial.orderId} /> : null}
      <FormSection title="Document">
        <Field label="Număr" className="col-span-12 md:col-span-3" hint={id ? undefined : "Se rezervă la salvare."}>
          <div className="a-input flex items-center font-mono text-ink-2">{id ? number : numberPreview ?? "—"}</div>
        </Field>
        <Field label="Încheiat la" name="issuedIn" className="col-span-12 sm:col-span-6 md:col-span-5">
          <input id="issuedIn" name="issuedIn" defaultValue={initial.issuedIn} className="a-input" />
        </Field>
        <Field label="La data" name="issuedOn" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="issuedOn" name="issuedOn" type="date" defaultValue={initial.issuedOn} className="a-input" />
        </Field>
      </FormSection>
      <Party prefix="sender" title="Expeditor (1)" d={initial.sender} />
      <Party prefix="consignee" title="Destinatar (2)" d={initial.consignee} />

      <FormSection title="Locuri (3, 4)">
        <Field label="Locul de încărcare (4)" name="pickup.place" className="col-span-12 md:col-span-4">
          <input id="pickup.place" name="pickup.place" defaultValue={initial.pickup.place} className="a-input" />
        </Field>
        <Field label="Țară încărcare" name="pickup.country" className="col-span-12 sm:col-span-6 md:col-span-2">
          <select id="pickup.country" name="pickup.country" defaultValue={initial.pickup.country ?? ""} className="a-select">
            <SelectOptions options={COUNTRY_OPTIONS} placeholder="—" />
          </select>
        </Field>
        <Field label="Data încărcării" name="pickup.date" className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="pickup.date" name="pickup.date" type="date" defaultValue={initial.pickup.date} className="a-input" />
          <FieldError name="pickup.date" />
        </Field>
        <Field label="Locul de livrare (3)" name="delivery.place" className="col-span-12 md:col-span-4">
          <input id="delivery.place" name="delivery.place" defaultValue={initial.delivery.place} className="a-input" />
        </Field>
        <Field label="Țară livrare" name="delivery.country" className="col-span-12 sm:col-span-6 md:col-span-2">
          <select id="delivery.country" name="delivery.country" defaultValue={initial.delivery.country ?? ""} className="a-select">
            <SelectOptions options={COUNTRY_OPTIONS} placeholder="—" />
          </select>
        </Field>
      </FormSection>

      <FormSection title="Transportator (16)">
        <Field label="Transportator" name="carrierName" className="col-span-12 md:col-span-4">
          <input id="carrierName" name="carrierName" defaultValue={initial.carrierName} className="a-input" />
        </Field>
        <Field label="Adresă transportator" name="carrierAddress" className="col-span-12 md:col-span-4">
          <input id="carrierAddress" name="carrierAddress" defaultValue={initial.carrierAddress} className="a-input" />
        </Field>
        <Field label="Număr mașină" name="plate" className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="plate" name="plate" defaultValue={initial.plate} className="a-input" />
        </Field>
        <Field label="Nume șofer" name="driverName" className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="driverName" name="driverName" defaultValue={initial.driverName} className="a-input" />
        </Field>
        <Field label="Instrucțiuni pentru expeditor (13)" name="senderInstructions" className="col-span-12 md:col-span-6">
          <textarea id="senderInstructions" name="senderInstructions" defaultValue={initial.senderInstructions} className="a-textarea" rows={2} />
        </Field>
        <Field label="Documente înmânate transportatorului (5)" name="documentsHanded" className="col-span-12 md:col-span-6">
          <textarea id="documentsHanded" name="documentsHanded" defaultValue={initial.documentsHanded} className="a-textarea" rows={2} />
        </Field>
      </FormSection>

      <FormSection title="Mărfuri (6–12)" actions={<AddRowButton onClick={() => goods.add()}>Adaugă rând nou</AddRowButton>}>
        {goods.items.map((it, i) => (
          <div key={it.key} className="col-span-12 grid grid-cols-12 items-end gap-3 rounded-xl border border-line p-3">
            <Field label="Nr. pachete" name={`goods.${i}.packages`} className="col-span-6 md:col-span-2">
              <input id={`goods.${i}.packages`} name={`goods.${i}.packages`} defaultValue={numStr(it.value.packages)} className="a-input" inputMode="numeric" />
            </Field>
            <Field label="Mod de ambalare" name={`goods.${i}.packaging`} className="col-span-6 md:col-span-2">
              <select id={`goods.${i}.packaging`} name={`goods.${i}.packaging`} defaultValue={it.value.packaging ?? ""} className="a-select">
                <SelectOptions options={PACKAGING} placeholder="—" />
              </select>
            </Field>
            <Field label="Natura mărfii" name={`goods.${i}.nature`} className="col-span-12 md:col-span-4">
              <input id={`goods.${i}.nature`} name={`goods.${i}.nature`} defaultValue={it.value.nature} className="a-input" />
              <FieldError name={`goods.${i}.nature`} />
            </Field>
            <Field label="Greutate (kg)" name={`goods.${i}.grossKg`} className="col-span-5 md:col-span-2">
              <input id={`goods.${i}.grossKg`} name={`goods.${i}.grossKg`} defaultValue={numStr(it.value.grossKg)} className="a-input" inputMode="decimal" />
            </Field>
            <Field label="Volum (m³)" name={`goods.${i}.volumeM3`} className="col-span-5 md:col-span-1">
              <input id={`goods.${i}.volumeM3`} name={`goods.${i}.volumeM3`} defaultValue={numStr(it.value.volumeM3)} className="a-input" inputMode="decimal" />
            </Field>
            <div className="col-span-2 md:col-span-1">
              <RemoveRowButton onClick={() => goods.remove(it.key)} />
            </div>
          </div>
        ))}
      </FormSection>

      <FormSection title="Alte mențiuni">
        <Field label="Convenții speciale (19)" name="specialAgreements" className="col-span-12 md:col-span-4">
          <textarea id="specialAgreements" name="specialAgreements" defaultValue={initial.specialAgreements} className="a-textarea" rows={2} />
        </Field>
        <Field label="Rezerve și observații (18)" name="otherParticulars" className="col-span-12 md:col-span-4">
          <textarea id="otherParticulars" name="otherParticulars" defaultValue={initial.otherParticulars} className="a-textarea" rows={2} />
        </Field>
        <Field label="Plata la livrare / rambursare (15)" name="cashOnDelivery" className="col-span-12 md:col-span-4">
          <textarea id="cashOnDelivery" name="cashOnDelivery" defaultValue={initial.cashOnDelivery} className="a-textarea" rows={2} />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Creează CMR"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
