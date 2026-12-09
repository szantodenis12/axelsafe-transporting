/** Europe/Bucharest <-> <input type="datetime-local"> conversions. Isomorphic. */
const TZ = "Europe/Bucharest";

export function isoToLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("sv-SE", { timeZone: TZ }).slice(0, 16).replace(" ", "T");
}

/** "2026-12-03T14:30" (Bucharest wall time) -> ISO instant. */
export function localInputToIso(v?: string): string | undefined {
  if (!v) return undefined;
  const guess = Date.parse(`${v}:00Z`);
  if (Number.isNaN(guess)) return undefined;
  const shown = Date.parse(`${new Date(guess).toLocaleString("sv-SE", { timeZone: TZ }).replace(" ", "T")}Z`);
  const offset = shown - guess;
  return new Date(guess - offset).toISOString();
}
