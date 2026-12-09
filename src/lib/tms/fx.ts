/**
 * Cursul BNR (Banca Națională a României) — public XML feed, no key.
 *   https://www.bnr.ro/nbrfxrates.xml          (cursul zilei)
 *   https://www.bnr.ro/nbrfxrates10days.xml    (ultimele 10 zile)
 * Rates are RON per 1 unit (with `multiplier` for HUF/JPY…). Cached in memory for 1 h. SERVER ONLY.
 */
if (typeof window !== "undefined") {
  throw new Error("lib/tms/fx must never be bundled for the browser");
}

export type FxDay = { date: string; rates: Record<string, number> };

let cache: { at: number; days: FxDay[] } | null = null;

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
    const res = await fetch("https://www.bnr.ro/nbrfxrates10days.xml", { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) throw new Error(`BNR ${res.status}`);
    const days = parse(await res.text());
    if (days.length) cache = { at: Date.now(), days };
    return days;
  } catch (err) {
    console.error("[fx] BNR fetch failed:", err instanceof Error ? err.message : err);
    return cache?.days ?? [];
  }
}

/** Latest published rate RON per 1 unit of `currency` (1 for RON); null when unknown. */
export async function bnrRate(currency: string, onOrBefore?: string): Promise<{ rate: number; date: string } | null> {
  if (currency === "RON") return { rate: 1, date: onOrBefore ?? "" };
  const days = await bnrHistory();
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
