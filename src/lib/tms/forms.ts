/**
 * FormData helpers for server actions + the shared action result shape used by <ActionForm>.
 * Convention: nested values use dotted / indexed names, e.g. "client.price", "stops.0.city", "lines.2.qty".
 */

export type ActionState = {
  ok?: boolean;
  /** General error shown above the form. */
  error?: string;
  /** Per-field errors keyed by input name. */
  fieldErrors?: Record<string, string>;
  /** Success message (toast). */
  message?: string;
  /** Optional redirect target handled client-side after success. */
  redirectTo?: string;
};

export const initialActionState: ActionState = {};

export const str = (fd: FormData, name: string): string | undefined => {
  const v = fd.get(name);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t : undefined;
};
export const req = (fd: FormData, name: string): string => str(fd, name) ?? "";
/** Accepts "1.234,56", "1234.56", "1 234,56". */
export const num = (fd: FormData, name: string): number | undefined => parseNumber(str(fd, name));
export function parseNumber(v: string | undefined | null): number | undefined {
  if (v == null) return undefined;
  let s = String(v).replace(/\s/g, "");
  if (!s) return undefined;
  if (s.includes(",") && s.includes(".")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}
export const int = (fd: FormData, name: string): number | undefined => {
  const n = num(fd, name);
  return n == null ? undefined : Math.round(n);
};
export const bool = (fd: FormData, name: string): boolean => {
  const v = fd.get(name);
  return v === "on" || v === "true" || v === "1" || v === "da";
};
export const all = (fd: FormData, name: string): string[] => fd.getAll(name).filter((v): v is string => typeof v === "string" && v.trim() !== "").map((v) => v.trim());

/**
 * Collects indexed rows: rows(fd, "stops") → [{ city: "…", country: "…" }, …] from "stops.0.city", "stops.0.country", …
 * Rows whose every value is empty are dropped. Order follows the index.
 */
export function rows(fd: FormData, prefix: string): Record<string, string>[] {
  const map = new Map<number, Record<string, string>>();
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.(\\d+)\\.(.+)$`);
  for (const [key, value] of fd.entries()) {
    const m = re.exec(key);
    if (!m || typeof value !== "string") continue;
    const i = Number(m[1]);
    const row = map.get(i) ?? {};
    // multi-value (checkbox groups) → comma joined
    row[m[2]] = row[m[2]] != null ? `${row[m[2]]},${value.trim()}` : value.trim();
    map.set(i, row);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, r]) => r)
    .filter((r) => Object.values(r).some((v) => v !== "" && v !== "off"));
}
export const rowNum = (r: Record<string, string>, k: string) => parseNumber(r[k]);
export const rowStr = (r: Record<string, string>, k: string) => (r[k]?.trim() ? r[k].trim() : undefined);
export const rowBool = (r: Record<string, string>, k: string) => r[k] === "on" || r[k] === "true" || r[k] === "1";

/** Removes undefined keys (keeps the stored JSON small and diffs clean). */
export function clean<T extends Record<string, unknown>>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
}

export const isIsoDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Wraps an action body: maps thrown errors to { error }, lets Next redirects / notFound through. */
export async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_")) throw err;
    console.error("[tms action]", err instanceof Error ? err.message : err);
    return { error: err instanceof Error && !err.message.startsWith("[tms]") ? err.message : "Nu am putut salva. Încearcă din nou." };
  }
}
