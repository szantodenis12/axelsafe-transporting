/**
 * Facturi: isomorphic helpers (no server imports) shared by the client form, the print page and the UBL route.
 */
import { VAT_CODES, addDays, round2, vatOf, type Currency, type InvoiceData, type InvoiceLine, type VatKey } from "@/lib/tms/kinds";

export const EU_COUNTRIES = new Set(["RO", "HU", "BG", "AT", "DE", "IT", "FR", "ES", "PT", "NL", "BE", "LU", "PL", "CZ", "SK", "SI", "HR", "GR", "IE", "DK", "SE", "FI", "LT", "LV", "EE", "CY", "MT"]);

/** Cota TVA propusă pentru un client: RO → normală, UE cu cod TVA → taxare inversă (AE), restul → G (export). */
export function vatKeyForPartner(country: string | undefined, vatNumber: string | undefined, roRate = 21): VatKey {
  const c = (country ?? "RO").toUpperCase();
  if (c === "RO") return roRate === 11 ? "S11" : "S21";
  if (EU_COUNTRIES.has(c) && (vatNumber ?? "").trim()) return "AE";
  return "G";
}

/** Facturile către clienți străini nu intră în RO e-Factura. */
export const efacturaFor = (country: string | undefined, docType?: string): InvoiceData["efactura"] =>
  (country ?? "RO").toUpperCase() === "RO" && docType !== "proforma" ? "not_validated" : "exempt";

/** Scadența efectivă: după expediere (dacă s-a setat data expedierii) altfel scadența din factură. */
export const dueAfterSend = (d: Pick<InvoiceData, "sentDate" | "dueDays" | "dueDate">) => (d.sentDate ? addDays(d.sentDate, d.dueDays) : d.dueDate);

export const isReceivable = (d: Pick<InvoiceData, "docType">, status?: string) => d.docType !== "proforma" && d.docType !== "storno" && status !== "cancelled";

export type VatGroup = { key: VatKey; code: string; rate: number; lineNet: number; allowance: number; net: number; vat: number };

/** TVA pe cote, consecvent cu invoiceTotals (discountul se repartizează proporțional). */
export function vatBreakdown(lines: Pick<InvoiceLine, "quantity" | "price" | "vatKey">[], discount?: { mode: "percent" | "fixed"; value: number }): VatGroup[] {
  const map = new Map<VatKey, VatGroup>();
  for (const l of lines) {
    const v = vatOf(l.vatKey);
    const g = map.get(l.vatKey) ?? { key: l.vatKey, code: v.code, rate: v.rate, lineNet: 0, allowance: 0, net: 0, vat: 0 };
    g.lineNet = round2(g.lineNet + round2((l.quantity || 0) * (l.price || 0)));
    map.set(l.vatKey, g);
  }
  const groups = [...map.values()];
  const gross = round2(groups.reduce((s, g) => s + g.lineNet, 0));
  let cut = 0;
  if (discount && discount.value > 0 && gross > 0) cut = discount.mode === "percent" ? round2((gross * discount.value) / 100) : Math.min(discount.value, gross);
  let left = cut;
  groups.forEach((g, i) => {
    const part = i === groups.length - 1 ? left : round2((cut * g.lineNet) / (gross || 1));
    g.allowance = part;
    left = round2(left - part);
    g.net = round2(g.lineNet - part);
    g.vat = round2((g.net * g.rate) / 100);
  });
  return groups;
}

/** Mențiuni legale pentru cote speciale. */
export const VAT_NOTE: Partial<Record<VatKey, string>> = {
  AE: "Taxare inversă",
  K: "Scutit de TVA - livrare intracomunitară (taxare inversă)",
  G: "Scutit de TVA - export în afara UE",
  E: "Scutit de TVA",
  O: "Operațiune neimpozabilă în România",
};

export const vatLabelShort = (key: VatKey) => VAT_CODES.find((v) => v.key === key)?.label ?? key;

export type OrderOption = {
  id: string;
  number: string;
  clientId: string;
  label: string;
  currency: Currency;
  dueDays: number;
  lines: InvoiceLine[];
};

export type InvoiceFormValues = {
  id?: string;
  docType: InvoiceData["docType"];
  series?: string;
  number?: string;
  partnerId: string;
  orderIds: string[];
  bankIbans: string[];
  issuedBy: string;
  buyerRef: string;
  contractRef: string;
  despatchRef: string;
  issueDate: string;
  dueDays: number;
  currency: Currency;
  exchangeRate: string;
  account: string;
  paymentMethod: InvoiceData["paymentMethod"];
  lines: InvoiceLine[];
  discountMode: "percent" | "fixed";
  discountValue: string;
  notes: string;
};

export const CURRENCY_DECIMALS = 2;
