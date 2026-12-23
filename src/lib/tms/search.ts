/** Shared helpers for both TMS drivers: search text, diffs, filtering. Pure, isomorphic. */
import type { DataWhere, ListOptions, TmsRecord } from "./types";

/** Lowercase, no diacritics, single spaces. "Ștefan  Țară" → "stefan tara". */
export function normalise(v: string): string {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Driver GPS pings: high-frequency telemetry, kept out of the search text and the change history. */
const TELEMETRY_KEYS = new Set(["lastPosition", "positions", "eta", "geo"]);

/** Every string/number leaf of data (depth ≤ 4), plus number + title, normalised. Max 4000 chars. */
export function searchText(rec: { number?: string | null; title?: string | null; data: unknown }): string {
  const parts: string[] = [];
  if (rec.number) parts.push(rec.number);
  if (rec.title) parts.push(rec.title);
  const walk = (v: unknown, depth: number) => {
    if (parts.length > 400 || depth > 4 || v == null) return;
    if (typeof v === "string") {
      // skip ids / urls / long blobs
      if (v.length > 0 && v.length < 300 && !/^[0-9a-f-]{36}$/.test(v) && !v.startsWith("http")) parts.push(v);
    } else if (typeof v === "number") parts.push(String(v));
    else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (typeof v === "object") Object.entries(v as Record<string, unknown>).forEach(([k, x]) => { if (depth > 0 || !TELEMETRY_KEYS.has(k)) walk(x, depth + 1); });
  };
  walk(rec.data, 0);
  return normalise(parts.join(" ")).slice(0, 4000);
}

export function shallowDiff(before: Record<string, unknown>, after: Record<string, unknown>) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key];
    const b = after[key];
    if (TELEMETRY_KEYS.has(key)) continue;
    if (JSON.stringify(a) !== JSON.stringify(b)) changes[key] = { from: a ?? null, to: b ?? null };
  }
  return changes;
}

/** Merge a partial into data; undefined values delete the key. */
export function mergeData<T extends Record<string, unknown>>(data: T, patch: Partial<T>): T {
  const out: Record<string, unknown> = { ...data };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  return out as T;
}

/** jsonb `@>` semantics (same as the Supabase driver): every key of `where` must match; arrays must contain the value. */
export function matchesWhere(data: Record<string, unknown>, where?: DataWhere) {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    const d = data[k];
    return Array.isArray(d) ? d.includes(v) : d === v;
  });
}

/** In-memory filter + sort + page — used by the local driver (and as the reference behaviour). */
export function applyList<T>(rows: (TmsRecord<T> & { _search?: string })[], opts: ListOptions = {}) {
  const statuses = opts.status == null ? null : Array.isArray(opts.status) ? opts.status : [opts.status];
  const terms = opts.search ? normalise(opts.search).split(" ").filter(Boolean) : [];
  let out = rows.filter((r) => {
    if (opts.archived !== "all" && r.archived !== Boolean(opts.archived)) return false;
    if (statuses && !statuses.includes(r.status ?? "")) return false;
    if (opts.from && r.createdAt < opts.from) return false;
    if (opts.to && r.createdAt >= opts.to) return false;
    if (!matchesWhere(r.data as Record<string, unknown>, opts.where)) return false;
    if (terms.length) {
      const hay = r._search ?? searchText(r);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
  const order = opts.order ?? "created_desc";
  out = out.sort((a, b) => {
    if (order === "created_asc") return a.createdAt.localeCompare(b.createdAt);
    if (order === "updated_desc") return b.updatedAt.localeCompare(a.updatedAt);
    if (order === "number_desc") return (b.number ?? "").localeCompare(a.number ?? "", "ro", { numeric: true });
    return b.createdAt.localeCompare(a.createdAt);
  });
  const total = out.length;
  const offset = opts.offset ?? 0;
  const limit = opts.limit ?? 50;
  return { rows: out.slice(offset, offset + limit), total };
}

export const formatCounter = (prefix: string, value: number, pad: number) => prefix + (pad > 0 ? String(value).padStart(pad, "0") : String(value));
