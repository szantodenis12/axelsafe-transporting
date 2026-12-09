/**
 * Local file TMS store — DEVELOPMENT ONLY (`.data/tms.json`, uploads in `.data/tms-files/`).
 * Mirrors the Supabase driver behaviour; refuses to run in production.
 */
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { applyList, formatCounter, mergeData, searchText, shallowDiff } from "../search";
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

type Row = TmsRecord & { _search: string };
type Db = { version: 1; records: Row[]; events: TmsEvent[]; counters: Counter[] };

const dir = () => path.join(process.cwd(), ".data");
const FILE = () => path.join(dir(), "tms.json");
const FILES_DIR = () => path.join(dir(), "tms-files");

let queue: Promise<unknown> = Promise.resolve();
let cache: { db: Db; at: number } | null = null;

async function read(): Promise<Db> {
  if (cache && Date.now() - cache.at < 400) return cache.db;
  try {
    const raw = JSON.parse(await readFile(FILE(), "utf8")) as Db;
    const db: Db = { version: 1, records: raw.records ?? [], events: raw.events ?? [], counters: raw.counters ?? [] };
    cache = { db, at: Date.now() };
    return db;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, records: [], events: [], counters: [] };
    throw err;
  }
}

async function write(db: Db) {
  await mkdir(dir(), { recursive: true });
  const tmp = `${FILE()}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, JSON.stringify(db), "utf8");
  await rename(tmp, FILE());
  cache = { db, at: Date.now() };
}

function mutate<R>(fn: (db: Db) => R | Promise<R>): Promise<R> {
  const run = queue.then(async () => {
    cache = null;
    const db = await read();
    const result = await fn(db);
    await write(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

const strip = <T>(r: Row): TmsRecord<T> => {
  const { _search, ...rest } = r;
  void _search;
  return structuredClone(rest) as TmsRecord<T>;
};

const event = (recordId: string, kind: TmsKind, action: TmsEvent["action"], actor: Actor, message?: string, changes?: TmsEvent["changes"]): TmsEvent => ({
  id: randomUUID(),
  recordId,
  kind,
  action,
  message,
  changes,
  author: actor.name,
  authorId: actor.id ?? undefined,
  at: new Date().toISOString(),
});

export class LocalTmsStore implements TmsStore {
  readonly driver = "local" as const;

  constructor() {
    if (process.env.NODE_ENV === "production") throw new Error("Local TMS store is not allowed in production. Configure Supabase.");
  }

  async list<T>(kind: TmsKind, opts?: ListOptions) {
    const db = await read();
    const { rows, total } = applyList(db.records.filter((r) => r.kind === kind), opts);
    return { rows: rows.map((r) => strip<T>(r as Row)), total };
  }

  async all<T>(kind: TmsKind, where?: DataWhere) {
    return (await this.list<T>(kind, { where, limit: 10_000 })).rows;
  }

  async get<T>(id: string) {
    const r = (await read()).records.find((x) => x.id === id);
    return r ? strip<T>(r) : null;
  }

  async getMany<T>(ids: string[]) {
    const set = new Set(ids);
    return (await read()).records.filter((r) => set.has(r.id)).map((r) => strip<T>(r));
  }

  insert<T>(kind: TmsKind, input: NewRecord<T>, actor: Actor, message?: string) {
    return mutate((db) => {
      if (input.number && db.records.some((r) => r.kind === kind && r.number === input.number)) {
        throw new Error(`Numărul ${input.number} există deja.`);
      }
      const now = new Date().toISOString();
      const row: Row = {
        id: randomUUID(),
        kind,
        number: input.number || undefined,
        status: input.status || undefined,
        title: input.title || undefined,
        data: structuredClone(input.data) as Record<string, unknown>,
        archived: false,
        createdAt: now,
        updatedAt: now,
        createdBy: actor.id ?? undefined,
        updatedBy: actor.id ?? undefined,
        _search: "",
      };
      row._search = searchText(row);
      db.records.push(row);
      db.events.push(event(row.id, kind, "created", actor, message));
      return strip<T>(row);
    });
  }

  update<T>(id: string, patch: RecordPatch<T>, actor: Actor, ev?: { action?: TmsEvent["action"]; message?: string }) {
    return mutate((db) => {
      const row = db.records.find((r) => r.id === id);
      if (!row) throw new TmsNotFoundError(id);
      const before = { ...row.data, __status: row.status, __number: row.number, __title: row.title };
      if (patch.number !== undefined) {
        const n = patch.number || undefined;
        if (n && db.records.some((r) => r.id !== id && r.kind === row.kind && r.number === n)) throw new Error(`Numărul ${n} există deja.`);
        row.number = n;
      }
      if (patch.status !== undefined) row.status = patch.status || undefined;
      if (patch.title !== undefined) row.title = patch.title || undefined;
      if (patch.archived !== undefined) row.archived = patch.archived;
      if (patch.data) row.data = patch.replaceData ? (structuredClone(patch.data) as Record<string, unknown>) : mergeData(row.data, structuredClone(patch.data) as Record<string, unknown>);
      row.updatedAt = new Date().toISOString();
      row.updatedBy = actor.id ?? undefined;
      row._search = searchText(row);
      const changes = shallowDiff(before, { ...row.data, __status: row.status, __number: row.number, __title: row.title });
      const action = ev?.action ?? (patch.archived !== undefined ? (patch.archived ? "deleted" : "restored") : Object.keys(changes).length === 1 && changes.__status ? "status" : "updated");
      if (Object.keys(changes).length || ev?.message) db.events.push(event(id, row.kind, action, actor, ev?.message, changes));
      return strip<T>(row);
    });
  }

  remove(id: string, actor: Actor) {
    return mutate((db) => {
      const i = db.records.findIndex((r) => r.id === id);
      if (i < 0) throw new TmsNotFoundError(id);
      const row = db.records[i];
      db.records.splice(i, 1);
      db.events = db.events.filter((e) => e.recordId !== id);
      void actor;
      void row;
    });
  }

  async events(recordId: string) {
    return (await read()).events.filter((e) => e.recordId === recordId).sort((a, b) => b.at.localeCompare(a.at));
  }

  async recentEvents(limit = 30, kinds?: TmsKind[]) {
    const evs = (await read()).events.filter((e) => !kinds || kinds.includes(e.kind));
    return evs.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  }

  addEvent(recordId: string, action: TmsEvent["action"], message: string, actor: Actor, changes?: TmsEvent["changes"]) {
    return mutate((db) => {
      const row = db.records.find((r) => r.id === recordId);
      if (!row) throw new TmsNotFoundError(recordId);
      db.events.push(event(recordId, row.kind, action, actor, message, changes));
    });
  }

  nextNumber(series: string, defaults?: { prefix?: string; pad?: number }) {
    return mutate((db) => {
      let c = db.counters.find((x) => x.series === series);
      if (!c) {
        c = { series, prefix: defaults?.prefix ?? "", nextValue: 1, pad: defaults?.pad ?? 0 };
        db.counters.push(c);
      }
      const value = c.nextValue;
      c.nextValue += 1;
      return formatCounter(c.prefix, value, c.pad);
    });
  }

  async counters() {
    return structuredClone((await read()).counters);
  }

  setCounter(c: Counter) {
    return mutate((db) => {
      const i = db.counters.findIndex((x) => x.series === c.series);
      if (i >= 0) db.counters[i] = { ...c };
      else db.counters.push({ ...c });
    });
  }

  async uploadFile(recordId: string, file: { name: string; type: string; bytes: Uint8Array }) {
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
    const rel = `${recordId}/${Date.now()}-${safe}`;
    const abs = path.join(FILES_DIR(), rel);
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, file.bytes);
    await writeFile(`${abs}.type`, file.type || "application/octet-stream");
    return rel;
  }

  async fileUrl(p: string) {
    return `/admin/fisiere?path=${encodeURIComponent(p)}`;
  }

  async readFile(p: string) {
    const abs = path.join(FILES_DIR(), p);
    if (!abs.startsWith(FILES_DIR())) return null;
    try {
      const bytes = new Uint8Array(await readFile(abs));
      const type = await readFile(`${abs}.type`, "utf8").catch(() => "application/octet-stream");
      return { bytes, type };
    } catch {
      return null;
    }
  }

  async deleteFile(p: string) {
    const abs = path.join(FILES_DIR(), p);
    if (!abs.startsWith(FILES_DIR())) return;
    await rm(abs, { force: true });
    await rm(`${abs}.type`, { force: true });
  }
}
