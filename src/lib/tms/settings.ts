/**
 * Settings stored as `setting` records (title = key): company, nomenclatures, series list, templates live elsewhere.
 * Plus document numbering on top of the atomic counters. SERVER ONLY.
 */
import { companyData } from "@/content/companyData";
import {
  CARGO_TYPES,
  EXPENSE_CATEGORIES,
  PACKAGING,
  type CompanySettings,
  type Nomenclatures,
  type SeriesDoc,
} from "./kinds";
import type { Actor, TmsStore } from "./types";

if (typeof window !== "undefined") {
  throw new Error("lib/tms/settings must never be bundled for the browser");
}

export async function getSetting<T>(store: TmsStore, key: string, fallback: T): Promise<T> {
  const { rows } = await store.list<T>("setting", { where: { key }, limit: 1, archived: "all" });
  return rows[0] ? { ...fallback, ...rows[0].data } : fallback;
}

export async function saveSetting<T extends Record<string, unknown>>(store: TmsStore, key: string, data: T, actor: Actor) {
  const { rows } = await store.list("setting", { where: { key }, limit: 1, archived: "all" });
  if (rows[0]) return store.update(rows[0].id, { data: { ...data, key }, replaceData: true }, actor);
  return store.insert("setting", { title: key, data: { ...data, key } }, actor);
}

export const DEFAULT_COMPANY: CompanySettings = {
  name: companyData.legalName.value,
  vatNumber: companyData.vatNumber.value,
  regNumber: companyData.registrationNumber.value,
  address: {
    address: companyData.registeredOffice.value.street,
    city: companyData.registeredOffice.value.city,
    county: "Mureș",
    postalCode: companyData.registeredOffice.value.postalCode,
    country: "RO",
  },
  correspondence: { address: "Str. Apalinei nr. 18E", city: "Reghin", county: "Mureș", country: "RO" },
  contactPerson: "Cifor Florin Irimei",
  contactPhone: "+40759419010",
  email: companyData.email.value,
  phone: companyData.phone.value.display,
  website: companyData.siteUrl.value,
  banks: [],
  invoiceNotes: "Plata se face în termenul de scadență. Pentru întârzieri se aplică penalități de 0,1% pe zi.",
  defaultVatKey: "S21",
  defaultPaymentTermDays: 30,
};

export const getCompany = (store: TmsStore) => getSetting<CompanySettings>(store, "company", DEFAULT_COMPANY);

export const DEFAULT_NOMENCLATURES: Nomenclatures = {
  cargoTypes: [...CARGO_TYPES],
  invoiceServices: ["Servicii de transport rutier internațional", "Servicii de transport rutier intern", "Servicii de expediție", "Taxe de staționare", "Taxe de drum", "Refacturare cheltuieli"],
  expenseCategories: [...EXPENSE_CATEGORIES],
  packaging: [...PACKAGING],
};
export const getNomenclatures = (store: TmsStore) => getSetting<Nomenclatures>(store, "nomenclatures", DEFAULT_NOMENCLATURES);

/* ───────── document series ───────── */

export type SeriesDef = { doc: SeriesDoc; name: string; isDefault?: boolean; /** pentru comenzi: tipul de transport implicit */ transportType?: string };

/** Seeded from the series used in Quick Cargo (continue numbering there; editable in Setări › Serii). */
export const DEFAULT_SERIES: SeriesDef[] = [
  { doc: "order", name: "AXL", isDefault: true, transportType: "road_forwarding" },
  { doc: "order", name: "AXLP", transportType: "road_own_fleet" },
  { doc: "order", name: "AXLS", transportType: "road_subcontractor" },
  { doc: "invoice", name: "AXL", isDefault: true },
  { doc: "proforma", name: "AXLPF", isDefault: true },
  { doc: "receipt", name: "AXLC", isDefault: true },
  { doc: "quote", name: "COT", isDefault: true },
  { doc: "cmr", name: "CMR", isDefault: true },
  { doc: "debit_note", name: "AXLND", isDefault: true },
];

export async function getSeries(store: TmsStore): Promise<SeriesDef[]> {
  const s = await getSetting<{ list: SeriesDef[] }>(store, "series", { list: DEFAULT_SERIES });
  return s.list?.length ? s.list : DEFAULT_SERIES;
}

export async function seriesFor(store: TmsStore, doc: SeriesDoc): Promise<SeriesDef[]> {
  return (await getSeries(store)).filter((s) => s.doc === doc);
}

export async function defaultSeries(store: TmsStore, doc: SeriesDoc): Promise<string> {
  const list = await seriesFor(store, doc);
  return (list.find((s) => s.isDefault) ?? list[0])?.name ?? doc.toUpperCase();
}

export const counterKey = (doc: SeriesDoc, name: string) => `${doc}:${name}`;

/**
 * Reserves the next number of a series and returns the document number, e.g. ("order", "AXL") → "AXL-10".
 * Format: `${series}-${n}` (invoices "AXL-0407" when the counter is padded — set in Setări › Serii).
 */
export function nextDocNumber(store: TmsStore, doc: SeriesDoc, series: string) {
  return store.nextNumber(counterKey(doc, series), { prefix: `${series}-`, pad: 0 });
}

/** Number that the next document would get, without reserving it (for previews). */
export async function peekDocNumber(store: TmsStore, doc: SeriesDoc, series: string) {
  const c = (await store.counters()).find((x) => x.series === counterKey(doc, series));
  const prefix = c?.prefix ?? `${series}-`;
  const value = c?.nextValue ?? 1;
  return prefix + (c && c.pad > 0 ? String(value).padStart(c.pad, "0") : String(value));
}
