"use client";

import { useState } from "react";
import Link from "next/link";
import { Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { SERIES_DOC_LABEL, TRANSPORT_TYPES } from "@/lib/tms/kinds";
import { saveSeries } from "./actions";

export type SeriesFormValue = { orig?: string; name: string; doc: string; transportType?: string; isDefault: boolean; nextValue: number; pad: number };

export function SeriesForm({ value }: { value: SeriesFormValue }) {
  const [name, setName] = useState(value.name);
  const [doc, setDoc] = useState(value.doc);
  const [next, setNext] = useState(String(value.nextValue));
  const [pad, setPad] = useState(String(value.pad));
  const n = Math.max(1, Math.round(Number(next)) || 1);
  const p = Math.min(6, Math.max(0, Math.round(Number(pad)) || 0));
  const preview = `${name.toUpperCase() || "SERIE"}-${p > 0 ? String(n).padStart(p, "0") : n}`;

  return (
    <ActionForm action={saveSeries} className="space-y-6">
      {value.orig ? <input type="hidden" name="orig" value={value.orig} /> : null}
      <FormSection title={value.orig ? `Modifică seria ${value.name}` : "Serie nouă"}>
        <Field label="Serie" name="name" required hint="Litere mari și cifre, ex. AXL" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="name" name="name" value={name} onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={12} className="a-input font-mono" required />
          <FieldError name="name" />
        </Field>
        <Field label="Tip document" name="doc" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="doc" name="doc" value={doc} onChange={(e) => setDoc(e.target.value)} className="a-select">
            <SelectOptions options={SERIES_DOC_LABEL} />
          </select>
          <FieldError name="doc" />
        </Field>
        {doc === "order" ? (
          <Field label="Tip transport" name="transportType" hint="Seria se propune pentru acest tip de transport" className="col-span-12 sm:col-span-6 md:col-span-3">
            <select id="transportType" name="transportType" defaultValue={value.transportType ?? ""} className="a-select">
              <SelectOptions options={TRANSPORT_TYPES} placeholder="Oricare" />
            </select>
          </Field>
        ) : null}
        <Field label="Următorul număr" name="nextValue" required className="col-span-6 md:col-span-3">
          <input id="nextValue" name="nextValue" inputMode="numeric" value={next} onChange={(e) => setNext(e.target.value)} className="a-input" required />
          <FieldError name="nextValue" />
        </Field>
        <Field label="Zerouri în față" name="pad" hint="0 = fără (AXL-7), 4 = AXL-0007" className="col-span-6 md:col-span-3">
          <select id="pad" name="pad" value={pad} onChange={(e) => setPad(e.target.value)} className="a-select">
            {[0, 1, 2, 3, 4, 5, 6].map((x) => (
              <option key={x} value={x}>{x === 0 ? "0 (fără)" : `${x} cifre`}</option>
            ))}
          </select>
        </Field>
        <div className="col-span-12 flex flex-wrap items-center gap-x-8 gap-y-3">
          <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
            <input type="checkbox" name="isDefault" defaultChecked={value.isDefault} className="a-check" /> Serie implicită pentru acest tip de document
          </label>
          <p className="text-[0.875rem] text-ink-2">
            Următorul document va primi numărul <span className="a-chip" data-on="true">{preview}</span>
          </p>
        </div>
      </FormSection>
      <div className="flex items-center justify-end gap-2">
        <Link href="/admin/setari/serii" className="a-btn">Renunță</Link>
        <SubmitButton>Salvează seria</SubmitButton>
      </div>
    </ActionForm>
  );
}
