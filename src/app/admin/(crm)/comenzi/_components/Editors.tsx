"use client";

/** Repeatable cargo + stops editors shared by orders, quotes (and CMR from order). Names: cargo.N.*, load.N.*, unload.N.* */
import { ADR_CLASSES, COUNTRIES, type Cargo, type Stop } from "@/lib/tms/kinds";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { AddRowButton, FieldError, RemoveRowButton, useRepeater } from "@/components/admin/kit/client";
import { blankCargo, blankStop, numStr, type CustomsOption, type LocationOption } from "./shared";

const COUNTRY_OPTIONS = Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string]);

/* ───────────────────────── Cargo ───────────────────────── */

export function CargoEditor({ initial, cargoTypes, packaging }: { initial: Cargo[]; cargoTypes: string[]; packaging: string[] }) {
  const rep = useRepeater<Cargo>(initial, blankCargo);
  return (
    <FormSection title="Informații marfă" actions={<AddRowButton onClick={() => rep.add()}>Adaugă marfă</AddRowButton>}>
      {rep.items.map((it, i) => {
        const c = it.value;
        const n = (f: string) => `cargo.${i}.${f}`;
        return (
          <div key={it.key} className="col-span-12 rounded-xl border border-line p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="a-label">Marfă #{i + 1}</p>
              {rep.items.length > 1 ? <RemoveRowButton onClick={() => rep.remove(it.key)} label="Șterge marfa" /> : null}
            </div>
            <div className="grid grid-cols-12 gap-x-4 gap-y-3">
              <Field label="Încărcare" name={n("load")} className="col-span-6 md:col-span-2">
                <select id={n("load")} name={n("load")} defaultValue={c.load} className="a-select">
                  <option value="FTL">Complet (FTL)</option>
                  <option value="LTL">Parțial (LTL)</option>
                </select>
              </Field>
              <Field label="Tip marfă" name={n("type")} className="col-span-6 md:col-span-3">
                <select id={n("type")} name={n("type")} defaultValue={c.type ?? ""} className="a-select">
                  <SelectOptions options={cargoTypes} placeholder="—" />
                </select>
              </Field>
              <Field label="Mod de ambalare" name={n("packaging")} className="col-span-6 md:col-span-3">
                <select id={n("packaging")} name={n("packaging")} defaultValue={c.packaging ?? ""} className="a-select">
                  <SelectOptions options={packaging} placeholder="—" />
                </select>
              </Field>
              <Field label="Cantitate" name={n("quantity")} className="col-span-6 md:col-span-2">
                <input id={n("quantity")} name={n("quantity")} defaultValue={numStr(c.quantity)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Greutate (kg)" name={n("weightKg")} className="col-span-6 md:col-span-2">
                <input id={n("weightKg")} name={n("weightKg")} defaultValue={numStr(c.weightKg)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Lungime (m)" name={n("length")} className="col-span-4 md:col-span-2">
                <input id={n("length")} name={n("length")} defaultValue={numStr(c.length)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Lățime (m)" name={n("width")} className="col-span-4 md:col-span-2">
                <input id={n("width")} name={n("width")} defaultValue={numStr(c.width)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Înălțime (m)" name={n("height")} className="col-span-4 md:col-span-2">
                <input id={n("height")} name={n("height")} defaultValue={numStr(c.height)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Volum (m³)" name={n("volumeM3")} className="col-span-6 md:col-span-2">
                <input id={n("volumeM3")} name={n("volumeM3")} defaultValue={numStr(c.volumeM3)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Metri de podea (LDM)" name={n("ldm")} className="col-span-6 md:col-span-2">
                <input id={n("ldm")} name={n("ldm")} defaultValue={numStr(c.ldm)} className="a-input" inputMode="decimal" />
              </Field>
              <Field label="Clasă ADR" name={n("adrClass")} className="col-span-6 md:col-span-3">
                <select id={n("adrClass")} name={n("adrClass")} defaultValue={c.adrClass ?? ""} className="a-select">
                  <SelectOptions options={ADR_CLASSES} placeholder="—" />
                </select>
              </Field>
              <div className="col-span-6 flex flex-col justify-end gap-2 pb-1 md:col-span-3">
                <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
                  <input type="checkbox" name={n("ramp")} defaultChecked={c.ramp} className="a-check" /> Încărcare cu rampă
                </label>
                <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
                  <input type="checkbox" name={n("palletExchange")} defaultChecked={c.palletExchange} className="a-check" /> Schimb de paleți
                </label>
              </div>
              <Field label="Alte note / referințe" name={n("reference")} className="col-span-12 md:col-span-4">
                <input id={n("reference")} name={n("reference")} defaultValue={c.reference} className="a-input" />
              </Field>
              <Field label="Descriere marfă" name={n("description")} className="col-span-12 md:col-span-8">
                <input id={n("description")} name={n("description")} defaultValue={c.description} className="a-input" />
              </Field>
            </div>
          </div>
        );
      })}
    </FormSection>
  );
}

/* ───────────────────────── Stops ───────────────────────── */

export function StopsEditor({ kind, initial, locations, customs, allowSave = true }: { kind: Stop["kind"]; initial: Stop[]; locations: LocationOption[]; customs: CustomsOption[]; allowSave?: boolean }) {
  const rep = useRepeater<Stop>(initial.filter((s) => s.kind === kind), () => blankStop(kind));
  const load = kind === "load";
  return (
    <FormSection
      title={load ? "Locații încărcare" : "Locații descărcare"}
      actions={<AddRowButton onClick={() => rep.add()}>{load ? "Adaugă încărcare" : "Adaugă descărcare"}</AddRowButton>}
    >
      {rep.items.map((it, i) => {
        const s = it.value;
        const n = (f: string) => `${kind}.${i}.${f}`;
        const set = (patch: Partial<Stop>) => rep.update(it.key, patch);
        const txt = (f: keyof Stop, label: string, cls: string, extra?: { type?: string; required?: boolean; inputMode?: "tel" | "decimal" }) => (
          <Field label={label} name={n(f)} required={extra?.required} className={cls}>
            <input
              id={n(f)}
              name={n(f)}
              type={extra?.type ?? "text"}
              value={(s[f] as string | undefined) ?? ""}
              onChange={(e) => set({ [f]: e.target.value } as Partial<Stop>)}
              className="a-input"
              inputMode={extra?.inputMode}
            />
            <FieldError name={n(f)} />
          </Field>
        );
        return (
          <div key={it.key} className="col-span-12 rounded-xl border border-line p-4">
            <input type="hidden" name={n("locationId")} value={s.locationId ?? ""} />
            <input type="hidden" name={n("doneAt")} value={s.doneAt ?? ""} />
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="a-label">
                {load ? "Încărcare" : "Descărcare"} #{i + 1}
              </p>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Locație salvată"
                  className="a-select a-input-sm w-auto max-w-[220px]"
                  value={s.locationId ?? ""}
                  onChange={(e) => {
                    const loc = locations.find((l) => l.id === e.target.value);
                    if (!loc) return set({ locationId: undefined });
                    const d = loc.data;
                    set({ locationId: loc.id, company: d.company ?? "", address: d.address, city: d.city, postalCode: d.postalCode ?? "", country: d.country, contact: [d.contact, d.phone].filter(Boolean).join(" · "), gps: d.gps ?? "" });
                  }}
                >
                  <option value="">Locație salvată…</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
                {rep.items.length > 1 ? <RemoveRowButton onClick={() => rep.remove(it.key)} label="Șterge locația" /> : null}
              </div>
            </div>
            <div className="grid grid-cols-12 gap-x-4 gap-y-3">
              {txt("date", "Dată", "col-span-6 md:col-span-2", { type: "date" })}
              {txt("time", "Oră", "col-span-6 md:col-span-2", { type: "time" })}
              {txt("dateTo", "Până la (dată)", "col-span-6 md:col-span-2", { type: "date" })}
              {txt("timeTo", "Până la (oră)", "col-span-6 md:col-span-2", { type: "time" })}
              {txt("reference", "Referința", "col-span-12 md:col-span-4")}
              {txt("company", "Companie / Centru logistic", "col-span-12 md:col-span-4")}
              {txt("address", "Adresă", "col-span-12 md:col-span-4")}
              {txt("city", "Localitate", "col-span-6 md:col-span-2", { required: true })}
              {txt("postalCode", "Cod poștal", "col-span-6 md:col-span-2")}
              <Field label="Țară" name={n("country")} required className="col-span-12 sm:col-span-6 md:col-span-3">
                <select id={n("country")} name={n("country")} value={s.country} onChange={(e) => set({ country: e.target.value })} className="a-select">
                  <SelectOptions options={COUNTRY_OPTIONS} placeholder="Alege țara" />
                </select>
                <FieldError name={n("country")} />
              </Field>
              {txt("contact", "Persoană de contact", "col-span-12 sm:col-span-6 md:col-span-3")}
              {txt("gps", "Coordonate GPS", "col-span-12 sm:col-span-6 md:col-span-3")}
              <Field label="Punct vamal (opțional)" name={n("customsId")} className="col-span-12 sm:col-span-6 md:col-span-4">
                <select id={n("customsId")} name={n("customsId")} value={s.customsId ?? ""} onChange={(e) => set({ customsId: e.target.value || undefined })} className="a-select">
                  <SelectOptions options={customs.map((c) => [c.id, c.label] as [string, string])} placeholder="Fără punct vamal" />
                </select>
              </Field>
              {txt("notes", load ? "Observații încărcare" : "Observații descărcare", "col-span-12 md:col-span-5")}
              {allowSave && !s.locationId ? (
                <label className="col-span-12 flex items-center gap-2 text-[0.875rem] text-ink-2 md:col-span-3 md:self-end md:pb-2">
                  <input type="checkbox" name={n("saveLocation")} className="a-check" /> Salvează în locații
                </label>
              ) : null}
            </div>
          </div>
        );
      })}
    </FormSection>
  );
}
