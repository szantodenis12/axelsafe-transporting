/** Lenient parser for received UBL invoices (regex based, no XML dependency). SERVER ONLY. */
import { CURRENCIES, round2, type Currency } from "@/lib/tms/kinds";

export type ParsedLine = { description: string; unit?: string; quantity: number; price: number; vatRate: number };
export type ParsedInvoice = {
  number: string;
  creditNote: boolean;
  issueDate: string;
  dueDate?: string;
  currency: Currency;
  supplierName: string;
  supplierCui: string;
  totals: { net: number; vat: number; total: number };
  lines: ParsedLine[];
};

const unescapeXml = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const T = "(?:[\\w.-]+:)?";

/** First text value of <prefix:tag> inside `xml`. */
function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${T}${name}(?:\\s[^>]*)?>([^<]*)</${T}${name}>`).exec(xml);
  return m ? unescapeXml(m[1]).trim() || undefined : undefined;
}
/** Inner XML of the first <prefix:tag>…</prefix:tag>. */
function block(xml: string, name: string): string | undefined {
  const m = new RegExp(`<${T}${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${T}${name}>`).exec(xml);
  return m?.[1];
}
function blocks(xml: string, name: string): string[] {
  return [...xml.matchAll(new RegExp(`<${T}${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${T}${name}>`, "g"))].map((m) => m[1]);
}
const n = (v: string | undefined) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};

/** "RO 12345678" / "12345678" → "12345678" (digits only; foreign VAT ids keep their digits too). */
export const cuiDigits = (v: string | undefined) => (v ?? "").replace(/\D+/g, "");

export function parseReceivedInvoice(xml: string): ParsedInvoice | null {
  const creditNote = /<(?:[\w.-]+:)?CreditNote[\s>]/.test(xml);
  const supplier = block(xml, "AccountingSupplierParty") ?? "";
  // header = everything before the supplier block (top-level ID, dates, currency)
  const header = xml.slice(0, Math.max(0, xml.indexOf(supplier || "\u0000")));
  const number = tag(header || xml, "ID");
  const issueDate = tag(xml, "IssueDate");
  if (!number || !issueDate) return null;
  const cur = (tag(xml, "DocumentCurrencyCode") ?? "RON").toUpperCase();
  const currency = (CURRENCIES as readonly string[]).includes(cur) ? (cur as Currency) : "RON";
  const legal = block(supplier, "PartyLegalEntity") ?? "";
  const taxScheme = block(supplier, "PartyTaxScheme") ?? "";
  const supplierName = tag(legal, "RegistrationName") ?? tag(block(supplier, "PartyName") ?? "", "Name") ?? "";
  const supplierCui = cuiDigits(tag(taxScheme, "CompanyID") ?? tag(legal, "CompanyID"));

  const lm = block(xml, "LegalMonetaryTotal") ?? "";
  const lines: ParsedLine[] = blocks(xml, creditNote ? "CreditNoteLine" : "InvoiceLine").map((l) => {
    const item = block(l, "Item") ?? "";
    const qty = n(tag(l, creditNote ? "CreditedQuantity" : "InvoicedQuantity")) || 1;
    const lineNet = n(tag(l, "LineExtensionAmount"));
    const price = n(tag(block(l, "Price") ?? "", "PriceAmount")) || round2(lineNet / qty);
    return {
      description: tag(item, "Name") ?? tag(item, "Description") ?? "Servicii",
      unit: /unitCode="([^"]+)"/.exec(l)?.[1],
      quantity: qty,
      price,
      vatRate: n(tag(block(item, "ClassifiedTaxCategory") ?? "", "Percent")),
    };
  });
  const net = n(tag(lm, "TaxExclusiveAmount")) || round2(lines.reduce((s, l) => s + l.quantity * l.price, 0));
  const total = n(tag(lm, "TaxInclusiveAmount")) || n(tag(lm, "PayableAmount"));
  const vat = round2(total - net);
  return { number, creditNote, issueDate, dueDate: tag(xml, "DueDate"), currency, supplierName, supplierCui, totals: { net: round2(net), vat, total: round2(total) }, lines };
}
