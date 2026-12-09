"use client";

import { useState } from "react";
import { Field } from "@/components/admin/kit";

type Opt = { id: string; name: string };
export type PartnerOptions = { client: Opt[]; carrier: Opt[]; driver: Opt[] };
const KINDS = { client: "Client", carrier: "Transportator", driver: "Șofer / angajat" } as const;

/** Partner kind select + dependent partner select. */
export function PartnerPicker({ options, kind: initialKind, partnerId }: { options: PartnerOptions; kind?: keyof typeof KINDS; partnerId?: string }) {
  const [kind, setKind] = useState<keyof typeof KINDS | "">(initialKind ?? "");
  const list = kind ? options[kind] : [];
  return (
    <>
      <Field label="Tip partener" name="partnerKind" className="col-span-12 sm:col-span-6 md:col-span-3">
        <select id="partnerKind" name="partnerKind" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS | "")} className="a-select">
          <option value="">— fără —</option>
          {Object.entries(KINDS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Partener" name="partnerId" className="col-span-12 sm:col-span-6 md:col-span-5">
        <select id="partnerId" name="partnerId" key={kind} defaultValue={kind === initialKind ? (partnerId ?? "") : ""} className="a-select" disabled={!kind}>
          <option value="">{kind ? "— alege —" : "Alege întâi tipul"}</option>
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
}
