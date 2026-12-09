"use client";

import { useState, useTransition } from "react";
import { Download } from "lucide-react";
import { AddRowButton, RemoveRowButton, useRepeater } from "@/components/admin/kit/client";
import { CURRENCIES, type Address, type BankAccount } from "@/lib/tms/kinds";
import { lookupCompanyAnaf } from "./actions";

type Branch = Address & { name: string };

export function BankRows({ initial }: { initial: BankAccount[] }) {
  const r = useRepeater<BankAccount>(initial, () => ({ iban: "" }));
  return (
    <div className="col-span-12 space-y-3">
      {r.items.map((it, i) => (
        <div key={it.key} className="grid grid-cols-12 items-end gap-3 rounded-xl border border-line p-3">
          <div className="col-span-12 md:col-span-4">
            <label className="a-field-label" htmlFor={`banks.${i}.iban`}>IBAN</label>
            <input id={`banks.${i}.iban`} name={`banks.${i}.iban`} defaultValue={it.value.iban} className="a-input font-mono" />
          </div>
          <div className="col-span-12 sm:col-span-6 md:col-span-3">
            <label className="a-field-label" htmlFor={`banks.${i}.bank`}>Bancă</label>
            <input id={`banks.${i}.bank`} name={`banks.${i}.bank`} defaultValue={it.value.bank} className="a-input" />
          </div>
          <div className="col-span-6 sm:col-span-3 md:col-span-2">
            <label className="a-field-label" htmlFor={`banks.${i}.currency`}>Monedă</label>
            <select id={`banks.${i}.currency`} name={`banks.${i}.currency`} defaultValue={it.value.currency ?? "RON"} className="a-select">
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="col-span-6 sm:col-span-3 md:col-span-2">
            <label className="a-field-label" htmlFor={`banks.${i}.swift`}>SWIFT</label>
            <input id={`banks.${i}.swift`} name={`banks.${i}.swift`} defaultValue={it.value.swift} className="a-input font-mono" />
          </div>
          <div className="col-span-12 flex justify-end md:col-span-1">
            <RemoveRowButton onClick={() => r.remove(it.key)} label="Șterge contul" />
          </div>
        </div>
      ))}
      <AddRowButton onClick={() => r.add()}>Adaugă cont bancar</AddRowButton>
    </div>
  );
}

export function BranchRows({ initial }: { initial: Branch[] }) {
  const r = useRepeater<Branch>(initial, () => ({ name: "" }));
  return (
    <div className="col-span-12 space-y-3">
      {r.items.map((it, i) => (
        <div key={it.key} className="grid grid-cols-12 items-end gap-3 rounded-xl border border-line p-3">
          <div className="col-span-12 sm:col-span-6 md:col-span-3">
            <label className="a-field-label" htmlFor={`branches.${i}.name`}>Denumire sucursală</label>
            <input id={`branches.${i}.name`} name={`branches.${i}.name`} defaultValue={it.value.name} className="a-input" />
          </div>
          <div className="col-span-12 sm:col-span-6 md:col-span-4">
            <label className="a-field-label" htmlFor={`branches.${i}.address`}>Adresă</label>
            <input id={`branches.${i}.address`} name={`branches.${i}.address`} defaultValue={it.value.address} className="a-input" />
          </div>
          <div className="col-span-6 md:col-span-2">
            <label className="a-field-label" htmlFor={`branches.${i}.city`}>Localitate</label>
            <input id={`branches.${i}.city`} name={`branches.${i}.city`} defaultValue={it.value.city} className="a-input" />
          </div>
          <div className="col-span-6 md:col-span-2">
            <label className="a-field-label" htmlFor={`branches.${i}.county`}>Județ</label>
            <input id={`branches.${i}.county`} name={`branches.${i}.county`} defaultValue={it.value.county} className="a-input" />
          </div>
          <input type="hidden" name={`branches.${i}.country`} value={it.value.country ?? "RO"} />
          <div className="col-span-12 flex justify-end md:col-span-1">
            <RemoveRowButton onClick={() => r.remove(it.key)} label="Șterge sucursala" />
          </div>
        </div>
      ))}
      <AddRowButton onClick={() => r.add()}>Adaugă sucursală</AddRowButton>
    </div>
  );
}

/** "Preluare date ANAF": fills denumire / adresă / Nr. Reg. Com. from the CUI typed above. */
export function AnafButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const setVal = (id: string, v?: string) => {
    const el = document.getElementById(id);
    if (v && el instanceof HTMLInputElement) el.value = v;
  };
  return (
    <div className="col-span-12 flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="a-btn"
        disabled={pending}
        onClick={() => {
          const cui = (document.getElementById("vatNumber") as HTMLInputElement | null)?.value ?? "";
          start(async () => {
            const res = await lookupCompanyAnaf(cui);
            if (!res.ok) return setMsg({ tone: "err", text: res.error });
            setVal("name", res.name);
            setVal("regNumber", res.regCom);
            setVal("address.address", res.address);
            setMsg({ tone: "ok", text: res.note ?? `Date preluate de la ANAF (${res.vatPayer ? "plătitor de TVA" : "neplătitor de TVA"}). Verifică adresa și completează localitatea.` });
          });
        }}
      >
        <Download size={15} aria-hidden /> {pending ? "Se caută…" : "Preluare date ANAF"}
      </button>
      {msg ? (
        <span role="status" className="text-[0.8125rem]" style={{ color: msg.tone === "ok" ? "var(--tone-green-fg)" : "var(--tone-red-fg)" }}>
          {msg.text}
        </span>
      ) : null}
    </div>
  );
}

