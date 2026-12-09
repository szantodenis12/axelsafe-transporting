"use client";

import { useState, useTransition } from "react";
import { ArrowLeftRight } from "lucide-react";
import { parseNumber } from "@/lib/tms/forms";
import { fmtMoney } from "@/lib/tms/format";
import { convertAmount } from "../facturi/fxActions";

/** Convertor la cursul BNR curent (RON ca pivot). */
export function Converter({ currencies }: { currencies: string[] }) {
  const [amount, setAmount] = useState("1.000");
  const [from, setFrom] = useState(currencies.includes("EUR") ? "EUR" : (currencies[0] ?? "RON"));
  const [to, setTo] = useState("RON");
  const [result, setResult] = useState<{ value?: number; error?: string; label?: string } | null>(null);
  const [pending, start] = useTransition();
  const opts = ["RON", ...currencies.filter((c) => c !== "RON")];

  function run() {
    const n = parseNumber(amount);
    if (n == null) {
      setResult({ error: "Introdu o sumă validă." });
      return;
    }
    start(async () => {
      const r = await convertAmount(n, from, to);
      setResult({ ...r, label: `${fmtMoney(n, from)} =` });
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
      className="grid grid-cols-12 items-end gap-3"
    >
      <div className="col-span-12 sm:col-span-4">
        <label className="a-field-label" htmlFor="cv-amount">Sumă</label>
        <input id="cv-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" className="a-input" />
      </div>
      <div className="col-span-5 sm:col-span-3">
        <label className="a-field-label" htmlFor="cv-from">Din</label>
        <select id="cv-from" value={from} onChange={(e) => setFrom(e.target.value)} className="a-select">
          {opts.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="col-span-2 flex justify-center pb-2">
        <button type="button" className="a-btn a-btn-icon a-btn-ghost" aria-label="Inversează monedele" onClick={() => { setFrom(to); setTo(from); }}>
          <ArrowLeftRight size={16} />
        </button>
      </div>
      <div className="col-span-5 sm:col-span-3">
        <label className="a-field-label" htmlFor="cv-to">În</label>
        <select id="cv-to" value={to} onChange={(e) => setTo(e.target.value)} className="a-select">
          {opts.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div className="col-span-12 flex flex-wrap items-center gap-4">
        <button type="submit" className="a-btn a-btn-primary" disabled={pending}>{pending ? "Se calculează…" : "Convertește"}</button>
        <p role="status" className="text-[1rem] text-ink">
          {result?.error ? <span style={{ color: "var(--tone-red-fg)" }}>{result.error}</span> : result?.value != null ? <><span className="text-ink-2">{result.label}</span> <span className="tabular font-semibold">{fmtMoney(result.value, to)}</span></> : null}
        </p>
      </div>
    </form>
  );
}
