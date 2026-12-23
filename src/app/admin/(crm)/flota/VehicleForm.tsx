import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { OWNERSHIP, VEHICLE_STATUS, VEHICLE_TYPES, type VehicleData } from "@/lib/tms/kinds";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import { saveVehicle } from "./actions";

export type Opt = { id: string; name: string; own?: boolean };

const EURO = ["Euro 3", "Euro 4", "Euro 5", "Euro 6", "EEV"];

export function VehicleForm({ id, data, owners, drivers }: { id?: string; data?: Partial<VehicleData>; owners: Opt[]; drivers: Opt[] }) {
  const d = data ?? {};
  const selectedDrivers = vehicleDriverIds(d);
  const types: string[] = [...VEHICLE_TYPES];
  if (d.type && !types.includes(d.type)) types.push(d.type);
  return (
    <ActionForm action={saveVehicle} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <FormSection title="Vehicul">
        <Field label="Nr. înmatriculare" name="plate" required className="col-span-12 sm:col-span-6 md:col-span-3" hint="Se salvează cu majuscule, fără spații.">
          <input id="plate" name="plate" defaultValue={d.plate} className="a-input uppercase" autoCapitalize="characters" required />
          <FieldError name="plate" />
          <label className="mt-2 flex items-center gap-2 text-[0.8125rem] text-ink-2">
            <input type="checkbox" name="allowDuplicate" className="a-check" /> Salvează oricum dacă numărul există deja
          </label>
        </Field>
        <Field label="Marcă / Model" name="make" required className="col-span-12 sm:col-span-6 md:col-span-5">
          <input id="make" name="make" defaultValue={d.make} className="a-input" placeholder="ex. Volvo FH 460" required />
          <FieldError name="make" />
        </Field>
        <Field label="Tip vehicul" name="type" className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="type" name="type" defaultValue={d.type ?? ""} className="a-select">
            <SelectOptions options={types} placeholder="— alege —" />
          </select>
        </Field>
        <Field label="Serie șasiu (VIN)" name="vin" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="vin" name="vin" defaultValue={d.vin} className="a-input uppercase" maxLength={17} />
        </Field>
        <Field label="Status" name="status" required className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="status" name="status" defaultValue={d.status ?? "active"} className="a-select">
            <SelectOptions options={VEHICLE_STATUS} />
          </select>
          <FieldError name="status" />
        </Field>
        <Field label="Tip proprietate" name="ownership" className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="ownership" name="ownership" defaultValue={d.ownership ?? ""} className="a-select">
            <SelectOptions options={OWNERSHIP} placeholder="— nespecificat —" />
          </select>
        </Field>
        <Field label="Proprietar (transportator)" name="ownerId" className="col-span-12 md:col-span-6" hint="Propria firmă apare prima.">
          <select id="ownerId" name="ownerId" defaultValue={d.ownerId ?? ""} className="a-select">
            <option value="">— alege —</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.own ? " (firma proprie)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <div className="col-span-12 md:col-span-6">
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="a-field-label">Șoferi</legend>
            {drivers.length ? (
              <div className="flex flex-wrap gap-2">
                {drivers.map((o) => (
                  <label key={o.id} className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1.5 text-[0.875rem] text-ink-2 has-[:checked]:border-[var(--tone-blue-solid)] has-[:checked]:bg-[var(--tone-blue-bg)] has-[:checked]:text-[var(--tone-blue-fg)]">
                    <input type="checkbox" name="driverIds" value={o.id} defaultChecked={selectedDrivers.includes(o.id)} className="a-check" />
                    {o.name}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-[0.875rem] text-ink-3">Nu există șoferi în lista de angajați.</p>
            )}
            <p className="a-field-hint">Bifează toți șoferii care conduc acest camion (primul din listă rămâne șoferul principal).</p>
          </fieldset>
        </div>
      </FormSection>

      <FormSection title="Date tehnice">
        <Field label="Prima înmatriculare" name="firstRegistration" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="firstRegistration" name="firstRegistration" type="date" defaultValue={d.firstRegistration} className="a-input" />
        </Field>
        <Field label="Combustibil" name="fuel" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="fuel" name="fuel" defaultValue={d.fuel ?? ""} className="a-select">
            <SelectOptions options={["Diesel", "Benzină", "Hibrid", "Electric"]} placeholder="—" />
          </select>
        </Field>
        <Field label="Normă EURO" name="euro" className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="euro" name="euro" defaultValue={d.euro ?? ""} className="a-select">
            <SelectOptions options={d.euro && !EURO.includes(d.euro) ? [...EURO, d.euro] : EURO} placeholder="—" />
          </select>
        </Field>
        <Field label="Nr. paleți" name="pallets" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="pallets" name="pallets" inputMode="numeric" defaultValue={d.pallets} className="a-input" />
        </Field>
        <Field label="Masă maximă (kg)" name="maxWeightKg" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="maxWeightKg" name="maxWeightKg" inputMode="numeric" defaultValue={d.maxWeightKg} className="a-input" />
        </Field>
        <Field label="Sarcină utilă (kg)" name="payloadKg" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="payloadKg" name="payloadKg" inputMode="numeric" defaultValue={d.payloadKg} className="a-input" />
        </Field>
        <Field label="Lungime (m)" name="length" className="col-span-4 md:col-span-2">
          <input id="length" name="length" inputMode="decimal" defaultValue={d.length} className="a-input" />
        </Field>
        <Field label="Lățime (m)" name="width" className="col-span-4 md:col-span-2">
          <input id="width" name="width" inputMode="decimal" defaultValue={d.width} className="a-input" />
        </Field>
        <Field label="Înălțime (m)" name="height" className="col-span-4 md:col-span-2">
          <input id="height" name="height" inputMode="decimal" defaultValue={d.height} className="a-input" />
        </Field>
      </FormSection>

      <FormSection title="GPS și observații">
        <Field label="Furnizor GPS" name="gpsProvider" className="col-span-12 sm:col-span-6">
          <input id="gpsProvider" name="gpsProvider" defaultValue={d.gps?.provider} className="a-input" />
        </Field>
        <Field label="ID dispozitiv GPS" name="gpsDevice" className="col-span-12 sm:col-span-6">
          <input id="gpsDevice" name="gpsDevice" defaultValue={d.gps?.deviceId} className="a-input" />
        </Field>
        <Field label="Observații" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={d.notes} className="a-textarea" />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={id ? `/admin/flota/${id}` : "/admin/flota"} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{id ? "Salvează modificările" : "Adaugă vehiculul"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Carriers → picker options with the own company first. */
export function ownerOptions(carriers: { id: string; data: { name: string; isOwnCompany?: boolean } }[]): Opt[] {
  return carriers
    .map((c) => ({ id: c.id, name: c.data.name, own: !!c.data.isOwnCompany }))
    .sort((a, b) => Number(!!b.own) - Number(!!a.own) || a.name.localeCompare(b.name, "ro"));
}
