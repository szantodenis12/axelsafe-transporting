/** Romanian formatting helpers. Isomorphic. */

const nf = new Map<string, Intl.NumberFormat>();
function numberFormat(min: number, max: number) {
  const key = `${min}:${max}`;
  let f = nf.get(key);
  if (!f) {
    f = new Intl.NumberFormat("ro-RO", { minimumFractionDigits: min, maximumFractionDigits: max });
    nf.set(key, f);
  }
  return f;
}

/** 1234.5 → "1.234,50" */
export const fmtNum = (n: number | undefined | null, decimals = 2) => (n == null || Number.isNaN(n) ? "—" : numberFormat(decimals, decimals).format(n));
/** 1234.5, "EUR" → "1.234,50 EUR" */
export const fmtMoney = (n: number | undefined | null, currency?: string) => (n == null || Number.isNaN(n) ? "—" : `${fmtNum(n)}${currency ? ` ${currency}` : ""}`);
export const fmtInt = (n: number | undefined | null) => (n == null ? "—" : numberFormat(0, 0).format(n));

/** "2026-12-03" or ISO → "03.12.2026" */
export function fmtDate(v?: string | null) {
  if (!v) return "—";
  const d = v.length === 10 ? new Date(`${v}T12:00:00Z`) : new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Bucharest" });
}
export function fmtDateTime(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Bucharest" });
}
/** "acum 5 min", "ieri", "acum 3 zile" */
export function fmtAgo(iso?: string | null) {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "acum câteva secunde";
  const m = Math.round(s / 60);
  if (m < 60) return `acum ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `acum ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return "ieri";
  if (d < 30) return `acum ${d} zile`;
  return fmtDate(iso);
}

/** Days from today (Bucharest) to the date; negative = past. */
export function daysUntil(date?: string | null) {
  if (!date) return null;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
  return Math.round((Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
}

/** Sum amounts per currency: [{amount, currency}] → { EUR: 10, RON: 5 } */
export function sumByCurrency(items: { amount: number; currency: string }[]) {
  const out: Record<string, number> = {};
  for (const i of items) out[i.currency] = Math.round(((out[i.currency] ?? 0) + i.amount) * 100) / 100;
  return out;
}
export const fmtByCurrency = (m: Record<string, number>) =>
  Object.entries(m)
    .filter(([, v]) => v !== 0)
    .map(([c, v]) => fmtMoney(v, c))
    .join(" · ") || "0";
