"use client";

/**
 * Client islands shared by the three invoice forms (clienți, transportatori, furnizori):
 * due-date calculator, currency + BNR rate, and a simple lines editor with live totals.
 */
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Field } from "@/components/admin/kit";
import { AddRowButton, FieldError, RemoveRowButton, useRepeater } from "@/components/admin/kit/client";
import { parseNumber } from "@/lib/tms/forms";
import { CURRENCIES, addDays, simpleTotals, type Currency } from "@/lib/tms/kinds";
import { fmtMoney } from "@/lib/tms/format";
import { fetchRate } from "./fxActions";

/** Data de bază + zile → scadență (live). Renders three fields on the parent's 12-col grid. */
export function DueFields({ baseName, baseLabel, defaultBase, defaultDays, defaultDue, onBase }: { baseName: string; baseLabel: string; defaultBase: string; defaultDays: number; defaultDue?: string; onBase?: (v: string) => void }) {
  const [base, setBase] = useState(defaultBase);
  const [days, setDays] = useState(String(defaultDays));
  const due = base ? addDays(base, Math.round(parseNumber(days) ?? 0)) : (defaultDue ?? "");
  return (
    <>
      <Field label={baseLabel} name={baseName} required className="col-span-12 sm:col-span-4 md:col-span-3">
        <input
          id={baseName}
          name={baseName}
          type="date"
          value={base}
          onChange={(e) => {
            setBase(e.target.value);
            onBase?.(e.target.value);
          }}
          className="a-input"
          required
        />
        <FieldError name={baseName} />
      </Field>
      <Field label="Scadență (zile)" name="dueDays" required className="col-span-6 sm:col-span-4 md:col-span-3">
        <input id="dueDays" name="dueDays" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className="a-input" required />
      </Field>
      <Field label="Dată scadență" name="dueDate" className="col-span-6 sm:col-span-4 md:col-span-3">
        <input id="dueDate" name="dueDate" type="date" value={due} readOnly className="a-input" tabIndex={-1} />
      </Field>
    </>
  );
}

/** Monedă + curs BNR (completat automat, editabil). Fields: `currency`, `exchangeRate`. */
export function CurrencyFx({ defaultCurrency, defaultRate, dateName, forceCurrency, onCurrency, onRate }: { defaultCurrency: Currency; defaultRate?: string; dateName: string; forceCurrency?: Currency; onCurrency?: (c: Currency) => void; onRate?: (r: string) => void }) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [rate, setRate] = useState(defaultRate ?? "");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const touched = useRef(!!defaultRate);
  const wrap = useRef<HTMLDivElement>(null);
  const [date, setDate] = useState("");

  useEffect(() => {
    if (forceCurrency && forceCurrency !== currency) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- follows a currency chosen in another field
      setCurrency(forceCurrency);
      touched.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forceCurrency]);

  // follow the date input living elsewhere in the same form
  useEffect(() => {
    const form = wrap.current?.closest("form");
    if (!form) return;
    const read = () => setDate((form.elements.namedItem(dateName) as HTMLInputElement | null)?.value ?? "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial read of an uncontrolled input elsewhere in the form
    read();
    const h = (e: Event) => {
      if ((e.target as HTMLInputElement | null)?.name === dateName) read();
    };
    form.addEventListener("input", h);
    return () => form.removeEventListener("input", h);
  }, [dateName]);

  async function load(force: boolean) {
    if (currency === "RON") {
      setRate("1");
      setInfo("");
      return;
    }
    if (!force && touched.current) return;
    setBusy(true);
    const r = await fetchRate(currency, date || undefined);
    setBusy(false);
    if (r.rate) {
      setRate(String(r.rate).replace(".", ","));
      setInfo(`Curs BNR din ${r.date?.split("-").reverse().join(".")}`);
      touched.current = false;
    } else setInfo(r.error ?? "");
  }
  useEffect(() => {
    onRate?.(rate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rate]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetches the BNR rate when currency/date change
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, date]);

  return (
    <div ref={wrap} className="contents">
      <Field label="Monedă" name="currency" required className="col-span-6 sm:col-span-4 md:col-span-3">
        <select
          id="currency"
          name="currency"
          value={currency}
          onChange={(e) => {
            const c = e.target.value as Currency;
            setCurrency(c);
            touched.current = false;
            onCurrency?.(c);
          }}
          className="a-select"
        >
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Curs valutar (RON)" name="exchangeRate" hint={info || (currency === "RON" ? "Factură în RON." : undefined)} className="col-span-6 sm:col-span-4 md:col-span-3">
        <div className="flex gap-2">
          <input
            id="exchangeRate"
            name="exchangeRate"
            inputMode="decimal"
            value={rate}
            onChange={(e) => {
              touched.current = true;
              setRate(e.target.value);
            }}
            className="a-input"
            disabled={currency === "RON"}
          />
          {currency === "RON" ? <input type="hidden" name="exchangeRate" value="1" /> : null}
          <button type="button" className="a-btn a-btn-icon" onClick={() => void load(true)} disabled={currency === "RON" || busy} aria-label="Reia cursul BNR" title="Reia cursul BNR">
            <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
          </button>
        </div>
      </Field>
    </div>
  );
}

export type SimpleLine = { description: string; unit?: string; quantity: number; price: number; vatRate: number };

const nf = (s: string | undefined) => parseNumber(s) ?? 0;

/** Rânduri simple (transportatori / furnizori) + discount + totaluri live. Fields: lines.N.*, discountMode, discountValue. */
export function SimpleLinesEditor({ initial, withUnit, discount, currency, placeholder = "Descriere" }: { initial: SimpleLine[]; withUnit?: boolean; discount?: { mode: "percent" | "fixed"; value: number }; currency: Currency; placeholder?: string }) {
  const rep = useRepeater<SimpleLine>(initial, () => ({ description: "", unit: "transport", quantity: 1, price: 0, vatRate: 21 }));
  const [vals, setVals] = useState<Record<number, { q: string; p: string; v: string }>>({});
  const [dMode, setDMode] = useState<"percent" | "fixed">(discount?.mode ?? "percent");
  const [dVal, setDVal] = useState(discount ? String(discount.value).replace(".", ",") : "");
  const get = (key: number, l: SimpleLine) => vals[key] ?? { q: String(l.quantity), p: String(l.price), v: String(l.vatRate) };
  const set = (key: number, l: SimpleLine, patch: Partial<{ q: string; p: string; v: string }>) => setVals((m) => ({ ...m, [key]: { ...get(key, l), ...patch } }));
  const rows = rep.items.map((it) => {
    const g = get(it.key, it.value);
    return { quantity: nf(g.q), price: nf(g.p), vatRate: nf(g.v) };
  });
  const t = simpleTotals(rows, { mode: dMode, value: nf(dVal) });
  return (
    <div className="col-span-12 space-y-3">
      <div className="space-y-3">
        {rep.items.map((it, i) => {
          const g = get(it.key, it.value);
          const lineNet = nf(g.q) * nf(g.p);
          return (
            <div key={it.key} className="grid grid-cols-12 items-end gap-2 rounded-xl border border-line p-3">
              <div className={`col-span-12 ${withUnit ? "md:col-span-4" : "md:col-span-5"}`}>
                <label className="a-field-label" htmlFor={`lines.${i}.description`}>{placeholder}</label>
                <input id={`lines.${i}.description`} name={`lines.${i}.description`} defaultValue={it.value.description} className="a-input" />
              </div>
              {withUnit ? (
                <div className="col-span-6 md:col-span-1">
                  <label className="a-field-label" htmlFor={`lines.${i}.unit`}>U.M.</label>
                  <input id={`lines.${i}.unit`} name={`lines.${i}.unit`} defaultValue={it.value.unit} className="a-input" />
                </div>
              ) : null}
              <div className="col-span-6 md:col-span-1">
                <label className="a-field-label" htmlFor={`lines.${i}.quantity`}>Cant.</label>
                <input id={`lines.${i}.quantity`} name={`lines.${i}.quantity`} inputMode="decimal" value={g.q} onChange={(e) => set(it.key, it.value, { q: e.target.value })} className="a-input" />
              </div>
              <div className="col-span-6 md:col-span-2">
                <label className="a-field-label" htmlFor={`lines.${i}.price`}>Preț ({currency})</label>
                <input id={`lines.${i}.price`} name={`lines.${i}.price`} inputMode="decimal" value={g.p} onChange={(e) => set(it.key, it.value, { p: e.target.value })} className="a-input" />
              </div>
              <div className="col-span-6 md:col-span-1">
                <label className="a-field-label" htmlFor={`lines.${i}.vatRate`}>TVA %</label>
                <select id={`lines.${i}.vatRate`} name={`lines.${i}.vatRate`} value={g.v} onChange={(e) => set(it.key, it.value, { v: e.target.value })} className="a-select">
                  <option value="21">21</option>
                  <option value="11">11</option>
                  <option value="9">9</option>
                  <option value="0">0</option>
                </select>
              </div>
              <div className="col-span-10 md:col-span-2">
                <p className="a-field-label">Total fără TVA</p>
                <p className="tabular py-2 text-[0.9375rem] text-ink">{fmtMoney(lineNet, currency)}</p>
              </div>
              <div className="col-span-2 flex justify-end md:col-span-1">
                <RemoveRowButton onClick={() => rep.remove(it.key)} />
              </div>
            </div>
          );
        })}
      </div>
      <AddRowButton onClick={() => rep.add()}>Adaugă rând</AddRowButton>
      <div className="grid gap-4 border-t border-line pt-4 md:grid-cols-2">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="a-field-label" htmlFor="discountMode">Discount</label>
            <select id="discountMode" name="discountMode" value={dMode} onChange={(e) => setDMode(e.target.value as "percent" | "fixed")} className="a-select">
              <option value="percent">Procent (%)</option>
              <option value="fixed">Valoare fixă</option>
            </select>
          </div>
          <div>
            <label className="a-field-label" htmlFor="discountValue">Valoare</label>
            <input id="discountValue" name="discountValue" inputMode="decimal" value={dVal} onChange={(e) => setDVal(e.target.value)} className="a-input" />
          </div>
        </div>
        <dl className="ml-auto w-full max-w-xs space-y-1 text-[0.875rem]">
          <div className="flex justify-between"><dt className="text-ink-2">Total fără TVA</dt><dd className="tabular">{fmtMoney(t.net, currency)}</dd></div>
          <div className="flex justify-between"><dt className="text-ink-2">TVA</dt><dd className="tabular">{fmtMoney(t.vat, currency)}</dd></div>
          <div className="flex justify-between border-t border-line pt-1 text-[1rem] font-semibold"><dt>Total de plată</dt><dd className="tabular">{fmtMoney(t.total, currency)}</dd></div>
        </dl>
      </div>
    </div>
  );
}

/** Moneda + lines for the carrier / vendor forms: keeps the currency label of the line editor in sync. */
export function CurrencyAndLines({ defaultCurrency, defaultRate, dateName, lines, withUnit, discount, placeholder }: { defaultCurrency: Currency; defaultRate?: string; dateName: string; lines: SimpleLine[]; withUnit?: boolean; discount?: { mode: "percent" | "fixed"; value: number }; placeholder?: string }) {
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  return (
    <>
      <CurrencyFx defaultCurrency={defaultCurrency} defaultRate={defaultRate} dateName={dateName} onCurrency={setCurrency} />
      <SimpleLinesEditor initial={lines} withUnit={withUnit} discount={discount} currency={currency} placeholder={placeholder} />
    </>
  );
}
