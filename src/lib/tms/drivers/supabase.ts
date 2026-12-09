/**
 * Supabase TMS store (production). Tables from supabase/migrations/0003_tms.sql; service role only.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatCounter, mergeData, normalise, searchText, shallowDiff } from "../search";
import {
  TmsNotFoundError,
  type Actor,
  type Counter,
  type DataWhere,
  type ListOptions,
  type NewRecord,
  type RecordPatch,
  type TmsEvent,
  type TmsKind,
  type TmsRecord,
  type TmsStore,
} from "../types";

if (typeof window !== "undefined") {
  throw new Error("tms/drivers/supabase must never be bundled for the browser");
}

type Row = {
  id: string;
  kind: TmsKind;
  number: string | null;
  status: string | null;
  title: string | null;
  data: Record<string, unknown>;
  archived: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
};

type EventRow = {
  id: string;
  record_id: string;
  kind: TmsKind;
  action: string;
  message: string | null;
  changes: TmsEvent["changes"] | null;
  author: string | null;
  author_id: string | null;
  at: string;
};

const COLS = "id,kind,number,status,title,data,archived,created_at,updated_at,created_by,updated_by";
const BUCKET = "tms-files";

const toRecord = <T>(r: Row): TmsRecord<T> => ({
  id: r.id,
  kind: r.kind,
  number: r.number ?? undefined,
  status: r.status ?? undefined,
  title: r.title ?? undefined,
  data: (r.data ?? {}) as T,
  archived: r.archived,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  createdBy: r.created_by ?? undefined,
  updatedBy: r.updated_by ?? undefined,
});

const toEvent = (e: EventRow): TmsEvent => ({
  id: e.id,
  recordId: e.record_id,
  kind: e.kind,
  action: e.action,
  message: e.message ?? undefined,
  changes: e.changes ?? undefined,
  author: e.author ?? undefined,
  authorId: e.author_id ?? undefined,
  at: e.at,
});

/** Only real admin_users ids may go into the uuid FK columns. */
const uid = (actor: Actor) => (actor.id && /^[0-9a-f-]{36}$/i.test(actor.id) ? actor.id : null);

function fail(what: string, error: { message: string; code?: string } | null): never {
  if (error?.code === "23505") throw new Error("Numărul există deja. Alege alt număr.");
  throw new Error(`[tms] ${what}: ${error?.message ?? "unknown error"}`);
}

export class SupabaseTmsStore implements TmsStore {
  readonly driver = "supabase" as const;
  constructor(private readonly db: SupabaseClient) {}

  async list<T>(kind: TmsKind, opts: ListOptions = {}) {
    let q = this.db.from("tms_records").select(COLS, { count: "exact" }).eq("kind", kind);
    if (opts.archived !== "all") q = q.eq("archived", Boolean(opts.archived));
    if (opts.status != null) q = Array.isArray(opts.status) ? q.in("status", opts.status) : q.eq("status", opts.status);
    // Same semantics as the local driver: scalar equality, or "array contains" when the stored value is an array.
    for (const [k, v] of Object.entries(opts.where ?? {})) {
      if (!/^[a-zA-Z0-9_]+$/.test(k)) continue;
      if (typeof v === "string") {
        const s = JSON.stringify(v);
        q = q.or(`data->>${k}.eq.${s},data->${k}.cs.[${s}]`);
      } else {
        q = q.contains("data", { [k]: v });
      }
    }
    if (opts.from) q = q.gte("created_at", opts.from);
    if (opts.to) q = q.lt("created_at", opts.to);
    if (opts.search) {
      for (const term of normalise(opts.search).split(" ").filter(Boolean).slice(0, 6)) {
        q = q.ilike("search", `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
      }
    }
    const order = opts.order ?? "created_desc";
    if (order === "created_asc") q = q.order("created_at", { ascending: true });
    else if (order === "updated_desc") q = q.order("updated_at", { ascending: false });
    else if (order === "number_desc") q = q.order("number", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
    else q = q.order("created_at", { ascending: false });
    const offset = opts.offset ?? 0;
    const limit = Math.min(opts.limit ?? 50, 10_000);
    const { data, error, count } = await q.range(offset, offset + limit - 1);
    if (error) fail("list", error);
    return { rows: (data as Row[]).map((r) => toRecord<T>(r)), total: count ?? 0 };
  }

  async all<T>(kind: TmsKind, where?: DataWhere) {
    const out: TmsRecord<T>[] = [];
    for (let offset = 0; offset < 10_000; offset += 1000) {
      const { rows } = await this.list<T>(kind, { where, limit: 1000, offset, order: "created_asc" });
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out.reverse();
  }

  async get<T>(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { data, error } = await this.db.from("tms_records").select(COLS).eq("id", id).maybeSingle();
    if (error) fail("get", error);
    return data ? toRecord<T>(data as Row) : null;
  }

  async getMany<T>(ids: string[]) {
    const clean = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
    if (!clean.length) return [];
    const { data, error } = await this.db.from("tms_records").select(COLS).in("id", clean);
    if (error) fail("getMany", error);
    return (data as Row[]).map((r) => toRecord<T>(r));
  }

  async insert<T>(kind: TmsKind, input: NewRecord<T>, actor: Actor, message?: string) {
    const row = {
      kind,
      number: input.number || null,
      status: input.status || null,
      title: input.title || null,
      data: input.data as Record<string, unknown>,
      created_by: uid(actor),
      updated_by: uid(actor),
    };
    const { data, error } = await this.db
      .from("tms_records")
      .insert({ ...row, search: searchText({ number: row.number, title: row.title, data: row.data }) })
      .select(COLS)
      .single();
    if (error) fail("insert", error);
    const rec = toRecord<T>(data as Row);
    await this.pushEvent(rec.id, kind, "created", actor, message);
    return rec;
  }

  async update<T>(id: string, patch: RecordPatch<T>, actor: Actor, ev?: { action?: TmsEvent["action"]; message?: string }) {
    const current = await this.get<Record<string, unknown>>(id);
    if (!current) throw new TmsNotFoundError(id);
    const next = {
      number: patch.number !== undefined ? patch.number || undefined : current.number,
      status: patch.status !== undefined ? patch.status || undefined : current.status,
      title: patch.title !== undefined ? patch.title || undefined : current.title,
      archived: patch.archived ?? current.archived,
      data: patch.data ? (patch.replaceData ? (patch.data as Record<string, unknown>) : mergeData(current.data, patch.data as Record<string, unknown>)) : current.data,
    };
    const changes = shallowDiff(
      { ...current.data, __status: current.status, __number: current.number, __title: current.title },
      { ...next.data, __status: next.status, __number: next.number, __title: next.title },
    );
    const { data, error } = await this.db
      .from("tms_records")
      .update({
        number: next.number ?? null,
        status: next.status ?? null,
        title: next.title ?? null,
        archived: next.archived,
        data: next.data,
        search: searchText(next),
        updated_at: new Date().toISOString(),
        updated_by: uid(actor),
      })
      .eq("id", id)
      .select(COLS)
      .single();
    if (error) fail("update", error);
    const action = ev?.action ?? (patch.archived !== undefined ? (patch.archived ? "deleted" : "restored") : Object.keys(changes).length === 1 && changes.__status ? "status" : "updated");
    if (Object.keys(changes).length || ev?.message) await this.pushEvent(id, current.kind, action, actor, ev?.message, changes);
    return toRecord<T>(data as Row);
  }

  async remove(id: string, actor: Actor) {
    void actor;
    const { error } = await this.db.from("tms_records").delete().eq("id", id);
    if (error) fail("remove", error);
  }

  async events(recordId: string) {
    const { data, error } = await this.db.from("tms_events").select("*").eq("record_id", recordId).order("at", { ascending: false }).limit(500);
    if (error) fail("events", error);
    return (data as EventRow[]).map(toEvent);
  }

  async recentEvents(limit = 30, kinds?: TmsKind[]) {
    let q = this.db.from("tms_events").select("*").order("at", { ascending: false }).limit(limit);
    if (kinds?.length) q = q.in("kind", kinds);
    const { data, error } = await q;
    if (error) fail("recentEvents", error);
    return (data as EventRow[]).map(toEvent);
  }

  async addEvent(recordId: string, action: TmsEvent["action"], message: string, actor: Actor, changes?: TmsEvent["changes"]) {
    const rec = await this.get(recordId);
    if (!rec) throw new TmsNotFoundError(recordId);
    await this.pushEvent(recordId, rec.kind, action, actor, message, changes);
  }

  private async pushEvent(recordId: string, kind: TmsKind, action: TmsEvent["action"], actor: Actor, message?: string, changes?: TmsEvent["changes"]) {
    const { error } = await this.db.from("tms_events").insert({
      record_id: recordId,
      kind,
      action,
      message: message ?? null,
      changes: changes && Object.keys(changes).length ? changes : null,
      author: actor.name,
      author_id: uid(actor),
    });
    if (error) console.error("[tms] event insert failed:", error.message);
  }

  async nextNumber(series: string, defaults?: { prefix?: string; pad?: number }) {
    const { data, error } = await this.db.rpc("tms_next_number", { p_series: series, p_prefix: defaults?.prefix ?? "", p_pad: defaults?.pad ?? 0 });
    if (error) fail("nextNumber", error);
    return String(data);
  }

  async counters() {
    const { data, error } = await this.db.from("tms_counters").select("series,prefix,next_value,pad").order("series");
    if (error) fail("counters", error);
    return (data as { series: string; prefix: string; next_value: number; pad: number }[]).map((c) => ({ series: c.series, prefix: c.prefix, nextValue: Number(c.next_value), pad: c.pad }));
  }

  async setCounter(c: Counter) {
    const { error } = await this.db
      .from("tms_counters")
      .upsert({ series: c.series, prefix: c.prefix, next_value: c.nextValue, pad: c.pad, updated_at: new Date().toISOString() });
    if (error) fail("setCounter", error);
    void formatCounter;
  }

  async uploadFile(recordId: string, file: { name: string; type: string; bytes: Uint8Array }) {
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
    const p = `${recordId}/${Date.now()}-${safe}`;
    const { error } = await this.db.storage.from(BUCKET).upload(p, file.bytes, { contentType: file.type || "application/octet-stream", upsert: false });
    if (error) fail("upload", error);
    return p;
  }

  /** Same-origin proxy (session-checked) instead of expiring signed URLs. */
  async fileUrl(p: string) {
    return `/admin/fisiere?path=${encodeURIComponent(p)}`;
  }

  async readFile(p: string) {
    const { data, error } = await this.db.storage.from(BUCKET).download(p);
    if (error || !data) return null;
    return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || "application/octet-stream" };
  }

  async deleteFile(p: string) {
    await this.db.storage.from(BUCKET).remove([p]);
  }
}
