/**
 * Platforma de transport (TMS) — generic record store contract.
 * Every module (comenzi, cotații, facturi, parteneri, flotă …) stores its rows as TmsRecord with a `kind`;
 * the per-kind shape of `data` lives in src/lib/tms/kinds/*.ts (zod schemas).
 */
import type { Actor } from "@/lib/leads/types";

export type { Actor };

export type TmsKind =
  | "quote" // Cotații
  | "order" // Comenzi
  | "cmr" // CMR
  | "invoice" // Facturi clienți
  | "carrier_invoice" // Facturi transportatori
  | "vendor_invoice" // Facturi furnizori
  | "payment" // Încasări / plăți / chitanțe
  | "client" // Clienți
  | "carrier" // Transportatori
  | "vendor" // Furnizori
  | "location" // Locații salvate
  | "route" // Rute (hartă + km)
  | "customs" // Puncte vamale
  | "vehicle" // Flotă
  | "driver" // Șoferi / angajați
  | "expense" // Cheltuieli
  | "incident" // Incidente
  | "task" // Task-uri
  | "calendar" // Evenimente planificator
  | "doc" // Documente procedură
  | "template" // Șabloane e-mail / termeni
  | "setting"; // Setări (un singur record per cheie)

export type TmsRecord<T = Record<string, unknown>> = {
  id: string;
  kind: TmsKind;
  number?: string;
  status?: string;
  title?: string;
  data: T;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
};

export type TmsEvent = {
  id: string;
  recordId: string;
  kind: TmsKind;
  action: "created" | "updated" | "status" | "note" | "file" | "document" | "deleted" | "restored" | (string & {});
  message?: string;
  changes?: Record<string, { from: unknown; to: unknown }>;
  author?: string;
  authorId?: string;
  at: string;
};

export type DataWhere = Record<string, string | number | boolean>;

export type ListOptions = {
  status?: string | string[];
  /** Free text: matched against number, title and every text value in data (accent/case-insensitive). */
  search?: string;
  /** Exact matches on top-level keys of `data` (e.g. { clientId: "…" }). */
  where?: DataWhere;
  /** Default false: archived rows are hidden. "all" returns both. */
  archived?: boolean | "all";
  /** ISO date bounds on created_at (inclusive from, exclusive to). */
  from?: string;
  to?: string;
  order?: "created_desc" | "created_asc" | "updated_desc" | "number_desc";
  limit?: number;
  offset?: number;
};

export type NewRecord<T = Record<string, unknown>> = {
  number?: string;
  status?: string;
  title?: string;
  data: T;
};

export type RecordPatch<T = Record<string, unknown>> = {
  number?: string | null;
  status?: string | null;
  title?: string | null;
  /** Shallow-merged into the stored data (keys set to undefined are removed). */
  data?: Partial<T>;
  /** Replace data entirely instead of merging. */
  replaceData?: boolean;
  archived?: boolean;
};

export type Counter = { series: string; prefix: string; nextValue: number; pad: number };

export type StoredFile = { path: string; name: string; size: number; type: string; uploadedAt: string; uploadedBy?: string };

export interface TmsStore {
  readonly driver: "supabase" | "local";
  list<T = Record<string, unknown>>(kind: TmsKind, opts?: ListOptions): Promise<{ rows: TmsRecord<T>[]; total: number }>;
  /** Every non-archived row of a kind (reports, pickers). Capped at 10 000. */
  all<T = Record<string, unknown>>(kind: TmsKind, where?: DataWhere): Promise<TmsRecord<T>[]>;
  get<T = Record<string, unknown>>(id: string): Promise<TmsRecord<T> | null>;
  getMany<T = Record<string, unknown>>(ids: string[]): Promise<TmsRecord<T>[]>;
  insert<T = Record<string, unknown>>(kind: TmsKind, input: NewRecord<T>, actor: Actor, message?: string): Promise<TmsRecord<T>>;
  update<T = Record<string, unknown>>(id: string, patch: RecordPatch<T>, actor: Actor, event?: { action?: TmsEvent["action"]; message?: string }): Promise<TmsRecord<T>>;
  remove(id: string, actor: Actor): Promise<void>;
  events(recordId: string): Promise<TmsEvent[]>;
  recentEvents(limit?: number, kinds?: TmsKind[]): Promise<TmsEvent[]>;
  addEvent(recordId: string, action: TmsEvent["action"], message: string, actor: Actor, changes?: TmsEvent["changes"]): Promise<void>;
  /** Formats and reserves the next document number of a series (atomic). */
  nextNumber(series: string, defaults?: { prefix?: string; pad?: number }): Promise<string>;
  counters(): Promise<Counter[]>;
  setCounter(c: Counter): Promise<void>;
  uploadFile(recordId: string, file: { name: string; type: string; bytes: Uint8Array }): Promise<string>;
  fileUrl(path: string): Promise<string | null>;
  readFile(path: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  deleteFile(path: string): Promise<void>;
}

export class TmsNotFoundError extends Error {
  constructor(id: string) {
    super(`TMS record not found: ${id}`);
    this.name = "TmsNotFoundError";
  }
}

export class TmsNotConfiguredError extends Error {
  constructor(reason?: string) {
    super(reason ?? "TMS store is not configured");
    this.name = "TmsNotConfiguredError";
  }
}
