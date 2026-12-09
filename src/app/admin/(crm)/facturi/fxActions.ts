"use server";

import { tms } from "@/lib/tms/store";
import { bnrRate, convert } from "@/lib/tms/fx";

/** Cursul BNR pentru o monedă la o dată (ultimul curs publicat până la acea dată). */
export async function fetchRate(currency: string, date?: string): Promise<{ rate?: number; date?: string; error?: string }> {
  await tms();
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Monedă invalidă." };
  const r = await bnrRate(currency, date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined);
  if (!r || !r.rate) return { error: "Cursul BNR nu este disponibil acum. Îl poți introduce manual." };
  return { rate: Math.round(r.rate * 10000) / 10000, date: r.date };
}

/** Convertor la cursul BNR curent. */
export async function convertAmount(amount: number, from: string, to: string): Promise<{ value?: number; error?: string }> {
  await tms();
  if (!Number.isFinite(amount)) return { error: "Sumă invalidă." };
  const v = await convert(amount, from, to);
  return v == null ? { error: "Cursul BNR nu este disponibil acum." } : { value: v };
}
