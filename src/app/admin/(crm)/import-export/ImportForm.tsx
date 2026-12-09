"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Upload } from "lucide-react";
import { SubmitButton } from "@/components/admin/kit/client";
import { importPartners, type ImportState } from "./actions";

const STATE_LABEL = { ok: "Se importă", dup: "Există deja", invalid: "Invalid" } as const;
const STATE_TONE = { ok: "green", dup: "amber", invalid: "red" } as const;

export function ImportForm() {
  const [state, action] = useActionState<ImportState, FormData>(importPartners, {});
  const [kind, setKind] = useState<"client" | "carrier">("client");
  return (
    <form action={action} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="a-field-label" htmlFor="imp-kind">
            Ce imporți
          </label>
          <select id="imp-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value === "carrier" ? "carrier" : "client")} className="a-select">
            <option value="client">Clienți</option>
            <option value="carrier">Transportatori</option>
          </select>
        </div>
        <div>
          <label className="a-field-label" htmlFor="imp-file">
            Fișier CSV
          </label>
          <input id="imp-file" type="file" name="file" accept=".csv,text/csv,text/plain" className="a-input" />
        </div>
      </div>
      {state.text ? <input type="hidden" name="csv" value={state.text} /> : null}
      <p className="text-[0.8125rem] text-ink-3">
        Prima linie = antetul. Coloane recunoscute după nume: <span className="text-ink-2">Denumire, CUI, Adresa, Localitate, Tara, Telefon, Email</span>. Separatorul poate fi „;” sau „,”. Rândurile al căror CUI există deja sunt omise.
      </p>

      {state.error ? (
        <div role="alert" className="rounded-xl border px-4 py-3 text-[0.875rem]" style={{ background: "var(--tone-red-bg)", color: "var(--tone-red-fg)", borderColor: "color-mix(in srgb, var(--tone-red-solid) 30%, transparent)" }}>
          {state.error}
        </div>
      ) : null}

      {state.stage === "done" ? (
        <div role="status" className="flex items-center gap-2 rounded-xl border px-4 py-3 text-[0.875rem]" style={{ background: "var(--tone-green-bg)", color: "var(--tone-green-fg)", borderColor: "color-mix(in srgb, var(--tone-green-solid) 30%, transparent)" }}>
          <CheckCircle2 size={16} aria-hidden />
          {state.created} {state.created === 1 ? "înregistrare importată" : "înregistrări importate"}; {state.duplicates ?? 0} omise (CUI existent), {state.invalid ?? 0} invalide.
        </div>
      ) : null}

      {state.stage === "preview" && state.rows ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 text-[0.8125rem]">
            <span className="a-chip">Coloane: {state.mapping?.map((m) => `${m.field}${m.header ? ` ← ${m.header}` : " (lipsă)"}`).join(" · ")}</span>
          </div>
          <p className="text-[0.875rem] text-ink-2">
            {state.total} rânduri: <strong className="text-ink">{state.ready}</strong> de importat, {state.duplicates} duplicate (CUI existent), {state.invalid} invalide. Previzualizare primele {state.rows.length}.
          </p>
          <div className="a-table-wrap rounded-xl border border-line">
            <table className="a-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Denumire</th>
                  <th>CUI</th>
                  <th className="max-md:hidden">Adresă</th>
                  <th className="max-sm:hidden">Localitate</th>
                  <th className="max-sm:hidden">Țară</th>
                  <th className="max-lg:hidden">Telefon</th>
                  <th className="max-lg:hidden">Email</th>
                  <th>Stare</th>
                </tr>
              </thead>
              <tbody>
                {state.rows.map((r) => (
                  <tr key={r.n}>
                    <td className="muted tabular">{r.n}</td>
                    <td>{r.name || "—"}</td>
                    <td className="tabular">{r.vat || "—"}</td>
                    <td className="max-md:hidden">{r.address || "—"}</td>
                    <td className="max-sm:hidden">{r.city || "—"}</td>
                    <td className="max-sm:hidden">{r.country}</td>
                    <td className="max-lg:hidden">{r.phone || "—"}</td>
                    <td className="max-lg:hidden">{r.email || "—"}</td>
                    <td>
                      <span className="a-badge" data-tone={STATE_TONE[r.state]} title={r.reason}>
                        {STATE_LABEL[r.state]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <SubmitButton className="a-btn" name="intent" value="preview">
          <Upload size={15} aria-hidden /> Previzualizează
        </SubmitButton>
        {state.stage === "preview" && (state.ready ?? 0) > 0 ? (
          <SubmitButton className="a-btn a-btn-primary" name="intent" value="import">
            Importă {state.ready} {state.kind === "carrier" ? "transportatori" : "clienți"}
          </SubmitButton>
        ) : null}
      </div>
    </form>
  );
}
