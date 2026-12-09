"use server";

import { tms } from "@/lib/tms/store";
import type { ActionState } from "@/lib/tms/forms";
import { fetchCompany, type CompanyInfo } from "./company-lookup";

export type LookupState = ActionState & { company?: CompanyInfo };

/** Preluare date ANAF (CUI românesc) / VIES (UE). Fields: vat, country (optional). */
export async function lookupCompany(_prev: LookupState, fd: FormData): Promise<LookupState> {
  await tms();
  const vat = typeof fd.get("vat") === "string" ? String(fd.get("vat")) : "";
  const country = typeof fd.get("country") === "string" ? String(fd.get("country")) : undefined;
  const r = await fetchCompany(vat, country);
  return r.ok ? { ok: true, company: r.company } : { ok: false, error: r.error };
}
