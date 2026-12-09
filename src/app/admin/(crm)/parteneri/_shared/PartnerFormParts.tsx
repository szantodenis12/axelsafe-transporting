"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { DownloadCloud, Loader2 } from "lucide-react";
import { Field, Notice, SelectOptions } from "@/components/admin/kit";
import { AddRowButton, FieldError, RemoveRowButton, useFormState, useRepeater } from "@/components/admin/kit/client";
import { COUNTRIES, CURRENCIES, type Address, type BankAccount, type Contact } from "@/lib/tms/kinds";
import { lookupCompany } from "./lookup";
import type { CompanyInfo } from "./company-lookup";

const COUNTRY_OPTIONS = Object.entries(COUNTRIES).map(([k, v]) => [k, `${v} (${k})`] as [string, string]);

export type IdentityDefaults = { name?: string; vatNumber?: string; regNumber?: string; vatPayer?: boolean; address?: Address };

/**
 * Name / CUI / reg. no. / VAT payer / address block with the "Preluare date ANAF / VIES" button.
 * Renders grid cells (col-span-12 …): place it directly inside a <FormSection>.
 */
export function IdentityFields({ defaults, nameLabel = "Denumire" }: { defaults?: IdentityDefaults; nameLabel?: string }) {
  const d = defaults ?? {};
  const formState = useFormState();
  const [name, setName] = useState(d.name ?? "");
  const [vat, setVat] = useState(d.vatNumber ?? "");
  const [reg, setReg] = useState(d.regNumber ?? "");
  const [vatPayer, setVatPayer] = useState(d.vatPayer ?? false);
  const [country, setCountry] = useState(d.address?.country ?? "RO");
  const [street, setStreet] = useState(d.address?.address ?? "");
  const [city, setCity] = useState(d.address?.city ?? "");
  const [county, setCounty] = useState(d.address?.county ?? "");
  const [postal, setPostal] = useState(d.address?.postalCode ?? "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "green" | "amber" | "red"; text: string } | null>(null);
  const [snapshot, setSnapshot] = useState("");
  const dupHref = formState.fieldErrors?._dupHref;

  async function run() {
    if (!vat.trim()) {
      setResult({ tone: "amber", text: "Introdu mai întâi CUI / numărul de TVA." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.set("vat", vat);
      fd.set("country", country);
      const r = await lookupCompany({}, fd);
      if (!r.ok || !r.company) {
        setResult({ tone: "red", text: r.error ?? "Nu am putut prelua datele." });
        return;
      }
      apply(r.company);
    } catch {
      setResult({ tone: "red", text: "Verificarea a eșuat. Încearcă din nou." });
    } finally {
      setBusy(false);
    }
  }

  function apply(c: CompanyInfo) {
    if (c.name) setName(c.name);
    if (c.address) setStreet(c.address);
    if (c.city) setCity(c.city);
    if (c.county) setCounty(c.county);
    if (c.regNumber) setReg(c.regNumber);
    if (c.vatPayer !== undefined) setVatPayer(c.vatPayer);
    setVat(c.vatNumber);
    setCountry(c.country);
    setSnapshot(JSON.stringify({ checkedAt: c.checkedAt, name: c.name, address: c.address, vatPayer: c.vatPayer, inactive: c.inactive, note: c.note }));
    const bad = c.inactive || c.valid === false;
    setResult({
      tone: bad ? "red" : c.note ? "amber" : "green",
      text: bad
        ? `${c.name ?? "Firma"}: ${c.note ?? "inactivă"}`
        : `Date preluate din ${c.source === "anaf" ? "ANAF" : "VIES"}${c.vatPayer ? " · plătitor de TVA" : ""}.${c.note ? ` ${c.note}` : ""}`,
    });
  }

  return (
    <>
      <input type="hidden" name="anafSnapshot" value={snapshot} />
      <Field label="Țară" name="address.country" className="col-span-12 sm:col-span-4 md:col-span-3">
        <select id="address.country" name="address.country" value={country} onChange={(e: ChangeEvent<HTMLSelectElement>) => setCountry(e.target.value)} className="a-select">
          <SelectOptions options={COUNTRY_OPTIONS} />
        </select>
      </Field>
      <Field label="CUI / CIF / cod TVA" name="vatNumber" error={formState.fieldErrors?.vatNumber} className="col-span-12 sm:col-span-8 md:col-span-5">
        <div className="flex flex-wrap gap-2">
          <input id="vatNumber" name="vatNumber" value={vat} onChange={(e) => setVat(e.target.value)} className="a-input min-w-[140px] flex-1" autoComplete="off" placeholder="RO12345678" />
          <button type="button" onClick={run} disabled={busy} className="a-btn">
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <DownloadCloud size={15} aria-hidden />}
            Preluare date ANAF / VIES
          </button>
        </div>
        {dupHref ? (
          <p className="a-field-error">
            <Link href={dupHref} className="underline">
              Deschide partenerul existent
            </Link>
          </p>
        ) : null}
      </Field>
      <Field label="Nr. Reg. Com." name="regNumber" className="col-span-12 md:col-span-4">
        <input id="regNumber" name="regNumber" value={reg} onChange={(e) => setReg(e.target.value)} className="a-input" placeholder="J12/345/2010" />
      </Field>
      {result ? (
        <div className="col-span-12" role="status">
          <Notice tone={result.tone}>{result.text}</Notice>
        </div>
      ) : null}
      <Field label={nameLabel} name="name" required error={formState.fieldErrors?.name} className="col-span-12 md:col-span-8">
        <input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} className="a-input" required />
      </Field>
      <div className="col-span-12 flex items-end md:col-span-4">
        <label className="flex items-center gap-2 pb-2 text-[0.875rem] text-ink-2">
          <input type="checkbox" name="vatPayer" checked={vatPayer} onChange={(e) => setVatPayer(e.target.checked)} className="a-check" />
          Plătitor de TVA
        </label>
      </div>
      <Field label="Adresă sediu (stradă, număr)" name="address.address" className="col-span-12 md:col-span-6">
        <input id="address.address" name="address.address" value={street} onChange={(e) => setStreet(e.target.value)} className="a-input" />
      </Field>
      <Field label="Localitate" name="address.city" className="col-span-12 sm:col-span-6 md:col-span-3">
        <input id="address.city" name="address.city" value={city} onChange={(e) => setCity(e.target.value)} className="a-input" />
      </Field>
      <Field label="Județ" name="address.county" className="col-span-6 md:col-span-2">
        <input id="address.county" name="address.county" value={county} onChange={(e) => setCounty(e.target.value)} className="a-input" />
      </Field>
      <Field label="Cod poștal" name="address.postalCode" className="col-span-6 md:col-span-1">
        <input id="address.postalCode" name="address.postalCode" value={postal} onChange={(e) => setPostal(e.target.value)} className="a-input" />
      </Field>
    </>
  );
}

/** "Adresă corespondență": collapsed, same as headquarters by default. */
export function CorrespondenceFields({ value }: { value?: Address }) {
  const [same, setSame] = useState(!value || Object.keys(value).length === 0);
  const v = value ?? {};
  return (
    <>
      <div className="col-span-12">
        <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
          <input type="checkbox" name="corrSame" checked={same} onChange={(e) => setSame(e.target.checked)} className="a-check" />
          La fel ca adresa sediului
        </label>
      </div>
      {same ? null : (
        <>
          <Field label="Adresă (stradă, număr)" name="corr.address" className="col-span-12 md:col-span-6">
            <input id="corr.address" name="corr.address" defaultValue={v.address} className="a-input" />
          </Field>
          <Field label="Localitate" name="corr.city" className="col-span-12 sm:col-span-6 md:col-span-3">
            <input id="corr.city" name="corr.city" defaultValue={v.city} className="a-input" />
          </Field>
          <Field label="Județ" name="corr.county" className="col-span-6 md:col-span-3">
            <input id="corr.county" name="corr.county" defaultValue={v.county} className="a-input" />
          </Field>
          <Field label="Cod poștal" name="corr.postalCode" className="col-span-6 md:col-span-3">
            <input id="corr.postalCode" name="corr.postalCode" defaultValue={v.postalCode} className="a-input" />
          </Field>
          <Field label="Țară" name="corr.country" className="col-span-6 md:col-span-3">
            <select id="corr.country" name="corr.country" defaultValue={v.country ?? "RO"} className="a-select">
              <SelectOptions options={COUNTRY_OPTIONS} />
            </select>
          </Field>
        </>
      )}
    </>
  );
}

/** Repeatable "Persoane de contact". Fields: contacts.N.name / role / phone / mobile / email / accountingEmail. */
export function ContactsEditor({ initial }: { initial?: Contact[] }) {
  const r = useRepeater<Contact>(initial ?? [], () => ({}));
  const state = useFormState();
  return (
    <div className="col-span-12 space-y-3">
      {r.items.map((it, i) => {
        const p = `contacts.${i}`;
        return (
          <div key={it.key} className="rounded-xl border border-line p-3">
            <div className="grid grid-cols-12 gap-3">
              <Field label="Nume" name={`${p}.name`} className="col-span-12 sm:col-span-6 md:col-span-3">
                <input id={`${p}.name`} name={`${p}.name`} defaultValue={it.value.name} className="a-input" />
              </Field>
              <Field label="Funcție" name={`${p}.role`} className="col-span-12 sm:col-span-6 md:col-span-3">
                <input id={`${p}.role`} name={`${p}.role`} defaultValue={it.value.role} className="a-input" />
              </Field>
              <Field label="Telefon" name={`${p}.phone`} className="col-span-12 sm:col-span-6 md:col-span-3">
                <input id={`${p}.phone`} name={`${p}.phone`} defaultValue={it.value.phone} className="a-input" inputMode="tel" />
              </Field>
              <Field label="Mobil" name={`${p}.mobile`} className="col-span-12 sm:col-span-6 md:col-span-3">
                <input id={`${p}.mobile`} name={`${p}.mobile`} defaultValue={it.value.mobile} className="a-input" inputMode="tel" />
              </Field>
              <Field label="E-mail" name={`${p}.email`} className="col-span-12 sm:col-span-6 md:col-span-4">
                <input id={`${p}.email`} name={`${p}.email`} defaultValue={it.value.email} className="a-input" type="email" />
              </Field>
              <Field label="E-mail contabilitate" name={`${p}.accountingEmail`} className="col-span-12 sm:col-span-6 md:col-span-4">
                <input id={`${p}.accountingEmail`} name={`${p}.accountingEmail`} defaultValue={it.value.accountingEmail} className="a-input" type="email" />
              </Field>
              <div className="col-span-12 flex items-end justify-end md:col-span-4">
                <RemoveRowButton onClick={() => r.remove(it.key)} label="Șterge persoana de contact" />
              </div>
            </div>
          </div>
        );
      })}
      {state.fieldErrors?.contacts ? <p className="a-field-error">{state.fieldErrors.contacts}</p> : null}
      <AddRowButton onClick={() => r.add()}>Adaugă persoană de contact</AddRowButton>
    </div>
  );
}

/** IBAN mod-97 (hint only; the server checks the basic shape). */
function ibanChecksumOk(iban: string): boolean {
  const s = iban.toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of v) rem = (rem * 10 + Number(c)) % 97;
  }
  return rem === 1;
}

function BankRow({ index, value, onRemove }: { index: number; value: BankAccount; onRemove: () => void }) {
  const p = `banks.${index}`;
  const state = useFormState();
  const [iban, setIban] = useState(value.iban ?? "");
  const shape = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban.toUpperCase().replace(/\s+/g, ""));
  const hint = !iban ? undefined : !shape ? "Format IBAN neobișnuit." : !ibanChecksumOk(iban) ? "Suma de control nu se potrivește: verifică IBAN-ul." : undefined;
  return (
    <div className="rounded-xl border border-line p-3">
      <div className="grid grid-cols-12 gap-3">
        <Field label="IBAN" name={`${p}.iban`} error={state.fieldErrors?.[`${p}.iban`]} hint={hint} className="col-span-12 md:col-span-5">
          <input id={`${p}.iban`} name={`${p}.iban`} value={iban} onChange={(e) => setIban(e.target.value.toUpperCase())} className="a-input font-mono" autoComplete="off" />
        </Field>
        <Field label="Bancă" name={`${p}.bank`} className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id={`${p}.bank`} name={`${p}.bank`} defaultValue={value.bank} className="a-input" />
        </Field>
        <Field label="Monedă" name={`${p}.currency`} className="col-span-6 md:col-span-2">
          <select id={`${p}.currency`} name={`${p}.currency`} defaultValue={value.currency ?? "RON"} className="a-select">
            <SelectOptions options={CURRENCIES} />
          </select>
        </Field>
        <Field label="SWIFT" name={`${p}.swift`} className="col-span-6 md:col-span-2">
          <input id={`${p}.swift`} name={`${p}.swift`} defaultValue={value.swift} className="a-input font-mono" />
        </Field>
        <div className="col-span-12 flex justify-end">
          <RemoveRowButton onClick={onRemove} label="Șterge contul bancar" />
        </div>
      </div>
    </div>
  );
}

/** Repeatable "Date bancare". Fields: banks.N.iban / bank / currency / swift. */
export function BanksEditor({ initial }: { initial?: BankAccount[] }) {
  const r = useRepeater<BankAccount>(initial ?? [], () => ({ iban: "" }));
  return (
    <div className="col-span-12 space-y-3">
      {r.items.map((it, i) => (
        <BankRow key={it.key} index={i} value={it.value} onRemove={() => r.remove(it.key)} />
      ))}
      <AddRowButton onClick={() => r.add()}>Adaugă cont bancar</AddRowButton>
    </div>
  );
}
