/**
 * Cursul BNR (Banca Națională a României) — public XML feed, no key.
 *   https://curs.bnr.ro/nbrfxrates10days.xml               (ultimele 10 zile)
 *   https://curs.bnr.ro/files/xml/years/nbrfxrates<an>.xml (tot anul, pentru documente mai vechi)
 * (moved from www.bnr.ro in 12.2026: the old www.bnr.ro/nbrfxrates*.xml URLs now 404 / redirect to the homepage)
 * Rates are RON per 1 unit (with `multiplier` for HUF/JPY…). Cached in memory (10 days: 1 h, yearly files: 6 h). SERVER ONLY.
 */
if (typeof window !== "undefined") {
  throw new Error("lib/tms/fx must never be bundled for the browser");
}

export type FxDay = { date: string; rates: Record<string, number> };

const FEED = "https://curs.bnr.ro";
let cache: { at: number; days: FxDay[] } | null = null;
const yearCache = new Map<number, { at: number; days: FxDay[] }>();

function parse(xml: string): FxDay[] {
  const days: FxDay[] = [];
  const cubeRe = /<Cube date="(\d{4}-\d{2}-\d{2})">([\s\S]*?)<\/Cube>/g;
  for (const m of xml.matchAll(cubeRe)) {
    const rates: Record<string, number> = {};
    for (const r of m[2].matchAll(/<Rate currency="([A-Z]{3})"(?: multiplier="(\d+)")?>([\d.]+)<\/Rate>/g)) {
      const mult = r[2] ? Number(r[2]) : 1;
      rates[r[1]] = Number(r[3]) / mult;
    }
    rates.RON = 1;
    days.push({ date: m[1], rates });
  }
  return days.sort((a, b) => b.date.localeCompare(a.date));
}

/** Last ~10 BNR publication days, newest first. Empty array when BNR is unreachable. */
export async function bnrHistory(): Promise<FxDay[]> {
  if (cache && Date.now() - cache.at < 3_600_000) return cache.days;
  try {
    const res = await fetch(`${FEED}/nbrfxrates10days.xml`, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) throw new Error(`BNR ${res.status}`);
    const days = parse(await res.text());
    if (days.length) cache = { at: Date.now(), days };
    return days;
  } catch (err) {
    console.error("[fx] BNR fetch failed:", err instanceof Error ? err.message : err);
    return cache?.days ?? [];
  }
}

async function bnrYear(year: number): Promise<FxDay[]> {
  const hit = yearCache.get(year);
  if (hit && Date.now() - hit.at < 6 * 3_600_000) return hit.days;
  try {
    const res = await fetch(`${FEED}/files/xml/years/nbrfxrates${year}.xml`, { signal: AbortSignal.timeout(12000), cache: "no-store" });
    if (!res.ok) throw new Error(`BNR ${res.status}`);
    const days = parse(await res.text());
    if (days.length) yearCache.set(year, { at: Date.now(), days });
    return days;
  } catch (err) {
    console.error(`[fx] BNR ${year} fetch failed:`, err instanceof Error ? err.message : err);
    return hit?.days ?? [];
  }
}

/** Every BNR day of this year and the previous one + the last 10 days, newest first (document-date conversions). */
export async function bnrFullHistory(): Promise<FxDay[]> {
  const y = new Date().getUTCFullYear();
  const [recent, cur, prev] = await Promise.all([bnrHistory(), bnrYear(y), bnrYear(y - 1)]);
  const byDate = new Map<string, FxDay>();
  for (const d of [...prev, ...cur, ...recent]) byDate.set(d.date, d);
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** BNR rate RON per 1 unit of `currency` (1 for RON) on the last publication on or before the date; null when unknown. */
export async function bnrRate(currency: string, onOrBefore?: string): Promise<{ rate: number; date: string } | null> {
  if (currency === "RON") return { rate: 1, date: onOrBefore ?? "" };
  const days = onOrBefore ? await bnrFullHistory() : await bnrHistory();
  const day = onOrBefore ? days.find((d) => d.date <= onOrBefore) ?? days[days.length - 1] : days[0];
  const rate = day?.rates[currency];
  return rate ? { rate, date: day.date } : null;
}

/** Converts using the latest BNR rates (RON pivot). Returns null when a rate is missing. */
export async function convert(amount: number, from: string, to: string): Promise<number | null> {
  if (from === to) return amount;
  const [a, b] = await Promise.all([bnrRate(from), bnrRate(to)]);
  if (!a || !b) return null;
  return Math.round(((amount * a.rate) / b.rate) * 100) / 100;
}
