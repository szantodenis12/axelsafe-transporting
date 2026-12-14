/**
 * e-Factura UBL 2.1 (CIUS-RO 1.0.1) generator. PURE: no server-only imports, usable from routes, actions and scripts.
 * Invoices become <Invoice> (standard UBL → validator FACT1); storno invoices become <CreditNote> (standard CN → validator FCN).
 */
import { EU_VAT_PREFIX, round2, vatOf, type Address, type BankAccount, type ClientData, type CompanySettings, type InvoiceData, type InvoiceDocType, type InvoiceLine, type OrderData } from "@/lib/tms/kinds";
import { vatBreakdown } from "@/app/admin/(crm)/facturi/shared";
import type { TmsRecord } from "@/lib/tms/types";

/** Județ (fără diacritice, minuscule) → cod ISO 3166-2:RO. */
export const COUNTY_CODE: Record<string, string> = {
  alba: "AB", arad: "AR", arges: "AG", bacau: "BC", bihor: "BH", "bistrita-nasaud": "BN", botosani: "BT", braila: "BR", brasov: "BV", bucuresti: "B", buzau: "BZ",
  calarasi: "CL", "caras-severin": "CS", cluj: "CJ", constanta: "CT", covasna: "CV", dambovita: "DB", dolj: "DJ", galati: "GL", giurgiu: "GR", gorj: "GJ",
  harghita: "HR", hunedoara: "HD", ialomita: "IL", iasi: "IS", ilfov: "IF", maramures: "MM", mehedinti: "MH", mures: "MS", neamt: "NT", olt: "OT", prahova: "PH",
  salaj: "SJ", "satu mare": "SM", sibiu: "SB", suceava: "SV", teleorman: "TR", timis: "TM", tulcea: "TL", valcea: "VL", vaslui: "VS", vrancea: "VN",
};
/** Fallback când clientul nu are județul completat: reședințe de județ / orașe mari. */
const CITY_COUNTY: Record<string, string> = {
  "cluj-napoca": "CJ", cluj: "CJ", oradea: "BH", sibiu: "SB", "targu mures": "MS", reghin: "MS", timisoara: "TM", iasi: "IS", brasov: "BV", constanta: "CT", craiova: "DJ",
  galati: "GL", ploiesti: "PH", arad: "AR", pitesti: "AG", bacau: "BC", "baia mare": "MM", suceava: "SV", "satu mare": "SM", "alba iulia": "AB", deva: "HD", "bistrita": "BN",
  "targu jiu": "GJ", "drobeta-turnu severin": "MH", "miercurea ciuc": "HR", "sfantu gheorghe": "CV", zalau: "SJ", slatina: "OT", ramnicu: "VL", focsani: "VN", braila: "BR",
};
/** Unitate internă → cod UN/ECE rec. 20. */
export const UNIT_CODE: Record<string, string> = { transport: "C62", cursă: "C62", lună: "MON", kilometru: "KMT", tonă: "TNE", bucată: "C62", oră: "HUR", zi: "DAY", palet: "C62" };

const TYPE_CODE: Record<InvoiceDocType, string> = { invoice: "380", storno: "381", advance: "386", proforma: "380", self: "389", debit_note: "383" };
const EXEMPT: Record<string, { reason: string; code?: string }> = {
  AE: { reason: "Taxare inversă", code: "VATEX-EU-AE" },
  K: { reason: "Scutit de TVA - livrare intracomunitară", code: "VATEX-EU-IC" },
  G: { reason: "Scutit de TVA - export în afara UE", code: "VATEX-EU-G" },
  E: { reason: "Scutit de TVA" },
  O: { reason: "Operațiune neimpozabilă în România", code: "VATEX-EU-O" },
};

export type BuildInvoiceUblInput = {
  invoice: TmsRecord<InvoiceData>;
  company: CompanySettings;
  client: TmsRecord<ClientData> | null;
  /** Factura stornată (pentru BillingReference la storno). */
  original?: TmsRecord<InvoiceData> | null;
  /** Comenzile facturate (rezervat; nu se transmit în XML deocamdată). */
  orders?: TmsRecord<OrderData>[];
};
export type BuildInvoiceUblResult = { xml: string; standard: "UBL" | "CN"; validator: "FACT1" | "FCN"; extern: boolean };

const esc = (s: string | number | undefined) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (n: number) => n.toFixed(2);
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^(judetul|jud\.?|municipiul)\s+/, "").replace(/\./g, "").trim();

/** "39875222" → "RO39875222"; "DE123" stays; Greece → "EL…". */
function vatId(raw: string | undefined, country: string): string {
  const v = (raw ?? "").replace(/[\s.\-]/g, "").toUpperCase();
  if (!v) return "";
  if (/^[A-Z]{2}/.test(v)) return v;
  return `${EU_VAT_PREFIX[country] ?? country}${v}`;
}

/** Adresă RO: CountrySubentity = RO-<cod>, București → CityName SECTOR1..6. */
function address(a: Address | undefined, tag: string, delivery = false): string {
  const country = (a?.country ?? "RO").toUpperCase();
  let city = (a?.city ?? "").trim();
  let sub: string | undefined;
  if (country === "RO") {
    sub = (a?.county ? COUNTY_CODE[fold(a.county)] : undefined) ?? CITY_COUNTY[fold(city)];
    const sector = /sector(?:ul)?\s*([1-6])/i.exec(`${city} ${a?.county ?? ""}`)?.[1];
    if (sector) sub = "B";
    if (sub === "B") city = `SECTOR${sector ?? "1"}`;
  }
  // Foreign addresses: CountrySubentity is free text, but the delivery address (BR-RO-210) requires it.
  if (delivery && !sub) sub = (a?.county || city || country).trim();
  const subTxt = sub && country === "RO" ? `RO-${sub}` : sub;
  return `<${tag}>
      ${a?.address ? `<cbc:StreetName>${esc(a.address)}</cbc:StreetName>` : ""}
      <cbc:CityName>${esc(city)}</cbc:CityName>
      ${a?.postalCode ? `<cbc:PostalZone>${esc(a.postalCode)}</cbc:PostalZone>` : ""}
      ${subTxt ? `<cbc:CountrySubentity>${esc(subTxt)}</cbc:CountrySubentity>` : ""}
      <cac:Country><cbc:IdentificationCode>${esc(country)}</cbc:IdentificationCode></cac:Country>
    </${tag}>`;
}

function taxCategory(code: string, rate: number, withExemption: boolean, tag = "cac:TaxCategory"): string {
  const ex = EXEMPT[code];
  return `<${tag}>
        <cbc:ID>${code}</cbc:ID>
        ${code === "O" ? "" : `<cbc:Percent>${rate.toFixed(2)}</cbc:Percent>`}
        ${withExemption && ex?.code ? `<cbc:TaxExemptionReasonCode>${ex.code}</cbc:TaxExemptionReasonCode>` : ""}
        ${withExemption && ex ? `<cbc:TaxExemptionReason>${esc(ex.reason)}</cbc:TaxExemptionReason>` : ""}
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </${tag}>`;
}

function party(opts: { name: string; addr?: Address; vat?: string; legalId?: string; email?: string; phone?: string }): string {
  return `<cac:Party>
      <cac:PartyName><cbc:Name>${esc(opts.name)}</cbc:Name></cac:PartyName>
      ${address(opts.addr, "cac:PostalAddress")}
      ${opts.vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${esc(opts.vat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${esc(opts.name)}</cbc:RegistrationName>
        ${opts.legalId ? `<cbc:CompanyID>${esc(opts.legalId)}</cbc:CompanyID>` : ""}
      </cac:PartyLegalEntity>
      ${opts.email || opts.phone ? `<cac:Contact>${opts.phone ? `<cbc:Telephone>${esc(opts.phone)}</cbc:Telephone>` : ""}${opts.email ? `<cbc:ElectronicMail>${esc(opts.email)}</cbc:ElectronicMail>` : ""}</cac:Contact>` : ""}
    </cac:Party>`;
}

function paymentMeans(d: InvoiceData, banks: BankAccount[], dueTag: string): string {
  const method = d.paymentMethod === "cash" ? "10" : d.paymentMethod === "card" ? "48" : "30";
  const due = dueTag;
  const chosen = banks.filter((b) => d.bankIbans.includes(b.iban));
  const sameCur = banks.filter((b) => !b.currency || b.currency === d.currency);
  const list = method !== "30" ? [] : chosen.length ? chosen : sameCur.length ? sameCur : banks;
  if (!list.length) return `<cac:PaymentMeans><cbc:PaymentMeansCode>${method === "30" ? "1" : method}</cbc:PaymentMeansCode>${due}</cac:PaymentMeans>`;
  return list
    .map((b) => `<cac:PaymentMeans><cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>${due}<cac:PayeeFinancialAccount><cbc:ID>${esc(b.iban.replace(/\s/g, ""))}</cbc:ID>${b.bank ? `<cbc:Name>${esc(b.bank)}</cbc:Name>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>`)
    .join("\n  ");
}

export function buildInvoiceUbl({ invoice: rec, company, client, original }: BuildInvoiceUblInput): BuildInvoiceUblResult {
  const d = rec.data;
  const c = client?.data;
  const credit = d.docType === "storno";
  const cc = (c?.address.country ?? "RO").toUpperCase();
  const supplierVat = vatId(company.vatNumber, "RO");
  const customerVat = c?.vatNumber && (c.vatPayer !== false || /^[A-Za-z]{2}/.test(c.vatNumber.trim())) ? vatId(c.vatNumber, cc) : "";
  const customerRoCui = cc === "RO" && !!(c?.vatNumber ?? "").trim();
  const extern = cc !== "RO" && !customerRoCui;

  // Storno: stored with negative quantities; a CreditNote carries positive amounts.
  const flip = credit && d.lines.reduce((s, l) => s + l.quantity * l.price, 0) < 0;
  const srcLines: InvoiceLine[] = flip ? d.lines.map((l) => ({ ...l, quantity: -l.quantity })) : d.lines;

  const groups = vatBreakdown(srcLines, d.discount);
  const lineSum = round2(srcLines.reduce((s, l) => s + round2(l.quantity * l.price), 0));
  const allowance = round2(groups.reduce((s, g) => s + g.allowance, 0));
  const net = round2(groups.reduce((s, g) => s + g.net, 0));
  const vat = round2(groups.reduce((s, g) => s + g.vat, 0));
  const total = round2(net + vat);
  const cur = d.currency;
  const fx = cur === "RON" ? 1 : (d.exchangeRate ?? 0);
  const onlyO = srcLines.length > 0 && srcLines.every((l) => vatOf(l.vatKey).code === "O");
  const noteText = [d.notes, ...[...new Set(srcLines.map((l) => EXEMPT[vatOf(l.vatKey).code]?.reason))]].filter(Boolean).join(" | ");

  const root = credit ? "CreditNote" : "Invoice";
  const lineTag = credit ? "CreditNoteLine" : "InvoiceLine";
  const qtyTag = credit ? "CreditedQuantity" : "InvoicedQuantity";
  const typeTag = credit ? "CreditNoteTypeCode" : "InvoiceTypeCode";

  const lines = srcLines
    .map((l, i) => {
      const v = vatOf(l.vatKey);
      return `<cac:${lineTag}>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:${qtyTag} unitCode="${UNIT_CODE[l.unit] ?? "C62"}">${l.quantity}</cbc:${qtyTag}>
    <cbc:LineExtensionAmount currencyID="${cur}">${amt(round2(l.quantity * l.price))}</cbc:LineExtensionAmount>
    <cac:Item>
      ${l.description ? `<cbc:Description>${esc(l.description)}</cbc:Description>` : ""}
      <cbc:Name>${esc(l.service)}</cbc:Name>
      ${taxCategory(v.code, v.rate, false, "cac:ClassifiedTaxCategory")}
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="${cur}">${l.price}</cbc:PriceAmount></cac:Price>
  </cac:${lineTag}>`;
    })
    .join("\n  ");

  // BR-IC-11/12: intra-community supply needs a delivery date and the delivery country.
  const delivery = srcLines.some((l) => vatOf(l.vatKey).code === "K")
    ? `<cac:Delivery><cbc:ActualDeliveryDate>${d.issueDate}</cbc:ActualDeliveryDate><cac:DeliveryLocation>${address(c?.address, "cac:Address", true)}</cac:DeliveryLocation></cac:Delivery>`
    : "";
  const dueTag = credit && d.dueDate ? `<cbc:PaymentDueDate>${d.dueDate}</cbc:PaymentDueDate>` : "";
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${root}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1</cbc:CustomizationID>
  <cbc:ID>${esc(rec.number)}</cbc:ID>
  <cbc:IssueDate>${d.issueDate}</cbc:IssueDate>
  ${credit ? "" : `<cbc:DueDate>${d.dueDate}</cbc:DueDate>`}
  <cbc:${typeTag}>${TYPE_CODE[d.docType]}</cbc:${typeTag}>
  ${noteText ? `<cbc:Note>${esc(noteText)}</cbc:Note>` : ""}
  <cbc:DocumentCurrencyCode>${cur}</cbc:DocumentCurrencyCode>
  ${cur !== "RON" ? "<cbc:TaxCurrencyCode>RON</cbc:TaxCurrencyCode>" : ""}
  ${d.buyerRef ? `<cbc:BuyerReference>${esc(d.buyerRef)}</cbc:BuyerReference>` : ""}
  ${original ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${esc(original.number)}</cbc:ID><cbc:IssueDate>${original.data.issueDate}</cbc:IssueDate></cac:InvoiceDocumentReference></cac:BillingReference>` : ""}
  ${d.despatchRef ? `<cac:DespatchDocumentReference><cbc:ID>${esc(d.despatchRef)}</cbc:ID></cac:DespatchDocumentReference>` : ""}
  ${d.contractRef ? `<cac:ContractDocumentReference><cbc:ID>${esc(d.contractRef)}</cbc:ID></cac:ContractDocumentReference>` : ""}
  <cac:AccountingSupplierParty>
    ${party({ name: company.name, addr: company.address, vat: onlyO ? "" : supplierVat, legalId: onlyO ? supplierVat : company.regNumber || company.vatNumber.replace(/^RO/i, ""), email: company.email, phone: company.phone })}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    ${party({ name: c?.name ?? d.partnerName ?? "", addr: c?.address, vat: onlyO ? "" : customerVat, legalId: (cc === "RO" ? c?.vatNumber?.replace(/^RO/i, "") : customerVat) || c?.regNumber || (extern ? "NA" : undefined), email: c?.contacts[0]?.accountingEmail || c?.contacts[0]?.email, phone: c?.contacts[0]?.phone })}
  </cac:AccountingCustomerParty>
  ${delivery}
  ${paymentMeans(d, company.banks, dueTag)}
  ${groups
    .filter((g) => g.allowance > 0)
    .map((g) => `<cac:AllowanceCharge><cbc:ChargeIndicator>false</cbc:ChargeIndicator><cbc:AllowanceChargeReasonCode>95</cbc:AllowanceChargeReasonCode><cbc:AllowanceChargeReason>Discount</cbc:AllowanceChargeReason><cbc:Amount currencyID="${cur}">${amt(g.allowance)}</cbc:Amount>${taxCategory(g.code, g.rate, false)}</cac:AllowanceCharge>`)
    .join("\n  ")}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${cur}">${amt(vat)}</cbc:TaxAmount>
    ${groups
      .map((g) => `<cac:TaxSubtotal><cbc:TaxableAmount currencyID="${cur}">${amt(g.net)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${cur}">${amt(g.vat)}</cbc:TaxAmount>${taxCategory(g.code, g.rate, true)}</cac:TaxSubtotal>`)
      .join("\n    ")}
  </cac:TaxTotal>
  ${cur !== "RON" && fx > 0 ? `<cac:TaxTotal><cbc:TaxAmount currencyID="RON">${amt(round2(vat * fx))}</cbc:TaxAmount></cac:TaxTotal>` : ""}
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${cur}">${amt(lineSum)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${cur}">${amt(net)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${cur}">${amt(total)}</cbc:TaxInclusiveAmount>
    ${allowance > 0 ? `<cbc:AllowanceTotalAmount currencyID="${cur}">${amt(allowance)}</cbc:AllowanceTotalAmount>` : ""}
    <cbc:PayableAmount currencyID="${cur}">${amt(total)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  ${lines}
</${root}>
`.replace(/\n\s*\n/g, "\n");

  return { xml, standard: credit ? "CN" : "UBL", validator: credit ? "FCN" : "FACT1", extern };
}
