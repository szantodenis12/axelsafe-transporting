"use client";

import { useState } from "react";
import { Field } from "@/components/admin/kit";
import { FieldError } from "@/components/admin/kit/client";

export type CarrierOpt = { id: string; name: string };
export type CarrierOrderOpt = { id: string; number: string; carrierId: string; label: string; currency: string };

/** Transportator + comenzile lui încă nelegate de o factură primită. */
export function CarrierPicker({ carriers, orders, partnerId, orderIds }: { carriers: CarrierOpt[]; orders: CarrierOrderOpt[]; partnerId: string; orderIds: string[] }) {
  const [pid, setPid] = useState(partnerId);
  const list = orders.filter((o) => o.carrierId === pid);
  return (
    <>
      <Field label="Transportator" name="partnerId" required className="col-span-12 md:col-span-6">
        <select id="partnerId" name="partnerId" value={pid} onChange={(e) => setPid(e.target.value)} className="a-select" required>
          <option value="">Alege transportatorul…</option>
          {carriers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <FieldError name="partnerId" />
      </Field>
      <div className="col-span-12 md:col-span-6">
        <p className="a-field-label">Comenzi</p>
        {!pid ? (
          <p className="text-[0.8125rem] text-ink-3">Alege întâi transportatorul.</p>
        ) : list.length === 0 ? (
          <p className="text-[0.8125rem] text-ink-3">Nicio comandă fără factură de la acest transportator.</p>
        ) : (
          <ul className="max-h-40 space-y-1 overflow-auto rounded-xl border border-line p-2">
            {list.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-[0.8125rem] hover:bg-[var(--tone-grey-bg)]">
                  <input type="checkbox" name="orderIds" value={o.id} defaultChecked={orderIds.includes(o.id)} className="a-check mt-0.5" />
                  <span className="min-w-0 flex-1">{o.label}</span>
                  <span className="tabular text-ink-3">{o.currency}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
