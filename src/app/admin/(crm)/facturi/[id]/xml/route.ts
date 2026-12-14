/**
 * GET /admin/facturi/[id]/xml: e-Factura UBL 2.1 (CIUS-RO 1.0.1) for a client invoice. Admin session required.
 * Upload it manually in ANAF SPV until the automatic connection is configured.
 */
import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/admin/auth";
import { getTmsStore } from "@/lib/tms/store";
import { getCompany } from "@/lib/tms/settings";
import { EU_VAT_PREFIX, round2, vatOf, type Address, type BankAccount, type ClientData, type InvoiceData, type InvoiceDocType } from "@/lib/tms/kinds";
import { vatBreakdown, type VatGroup } from "../../shared";

const COUNTY: Record<string, string> = {
  alba: "AB", arad: "AR", arges: "AG", bacau: "BC", bihor: "BH", "bistrita-nasaud": "BN", botosani: "BT", braila: "BR", brasov: "BV", bucuresti: "B", buzau: "BZ",
  calarasi: "CL", "caras-severin": "CS", cluj: "CJ", constanta: "CT", covasna: "CV", dambovita: "DB", dolj: "DJ", galati: "GL", giurgiu: "GR", gorj: "GJ",
  harghita: "HR", hunedoara: "HD", ialomita: "IL", iasi: "IS", ilfov: "IF", maramures: "MM", mehedinti: "MH", mures: "MS", neamt: "NT", olt: "OT", prahova: "PH",
  salaj: "SJ", "satu mare": "SM", sibiu: "SB", suceava: "SV", teleorman: "TR", timis: "TM", tulcea: "TL", valcea: "VL", vaslui: "VS", vrancea: "VN",
};
const TYPE_CODE: Record<InvoiceDocType, string> = { invoice: "380", storno: "381", advance: "386", proforma: "380", self: "389", debit_note: "383" };
const UNIT_CODE: Record<string, string> = { transport: "C62", cursă: "C62", lună: "MON", kilometru: "KMT", tonă: "TNE", bucată: "H87", oră: "HUR", zi: "DAY", palet: "PF" };
const EXEMPT: Record<string, { reason: string; code?: string }> = {
  AE: { reason: "Taxare inversă", code: "VATEX-EU-AE" },
  K: { reason: "Scutit de TVA - livrare intracomunitară", code: "VATEX-EU-IC" },
  G: { reason: "Scutit de TVA - export în afara UE", code: "VATEX-EU-G" },
  E: { reason: "Scutit de TVA" },
  O: { reason: "Operațiune neimpozabilă în România", code: "VATEX-EU-O" },
};

const esc = (s: string | number | undefined) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (n: number) => n.toFixed(2);
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^(judetul|jud\.?|municipiul)\s+/, "").trim();

/** "39875222" → "RO39875222"; "DE123" stays; Greece → "EL…". */
function vatId(raw: string | undefined, country: string): string {
  const v = (raw ?? "").replace(/[\s.\-]/g, "").toUpperCase();
  if (!v) return "";
  if (/^[A-Z]{2}/.test(v)) return v;
  return `${EU_VAT_PREFIX[country] ?? country}${v}`;
}

function address(a: Address | undefined, tag = "cac:PostalAddress"): string {
  const country = (a?.country ?? "RO").toUpperCase();
  const sub = country === "RO" && a?.county ? COUNTY[fold(a.county)] : undefined;
  return `<${tag}>
      ${a?.address ? `<cbc:StreetName>${esc(a.address)}</cbc:StreetName>` : ""}
      <cbc:CityName>${esc(a?.city ?? "")}</cbc:CityName>
      ${a?.postalCode ? `<cbc:PostalZone>${esc(a.postalCode)}</cbc:PostalZone>` : ""}
      ${sub ? `<cbc:CountrySubentity>RO-${sub}</cbc:CountrySubentity>` : ""}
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
      ${address(opts.addr)}
      ${opts.vat ? `<cac:PartyTaxScheme><cbc:CompanyID>${esc(opts.vat)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ""}
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${esc(opts.name)}</cbc:RegistrationName>
        ${opts.legalId ? `<cbc:CompanyID>${esc(opts.legalId)}</cbc:CompanyID>` : ""}
      </cac:PartyLegalEntity>
      ${opts.email || opts.phone ? `<cac:Contact>${opts.phone ? `<cbc:Telephone>${esc(opts.phone)}</cbc:Telephone>` : ""}${opts.email ? `<cbc:ElectronicMail>${esc(opts.email)}</cbc:ElectronicMail>` : ""}</cac:Contact>` : ""}
    </cac:Party>`;
}

function paymentMeans(d: InvoiceData, banks: BankAccount[]): string {
  const code = d.paymentMethod === "cash" ? "10" : d.paymentMethod === "card" ? "48" : d.paymentMethod === "bo" ? "60" : "30";
  if (code === "10" || code === "48") return `<cac:PaymentMeans><cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode></cac:PaymentMeans>`;
  const chosen = banks.filter((b) => d.bankIbans.includes(b.iban));
  const list = chosen.length ? chosen : banks.filter((b) => !b.currency || b.currency === d.currency).length ? banks.filter((b) => !b.currency || b.currency === d.currency) : banks;
  if (!list.length) return `<cac:PaymentMeans><cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode></cac:PaymentMeans>`;
  return list
    .map((b) => `<cac:PaymentMeans><cbc:PaymentMeansCode>${code}</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>${esc(b.iban.replace(/\s/g, ""))}</cbc:ID>${b.bank ? `<cbc:Name>${esc(b.bank)}</cbc:Name>` : ""}</cac:PayeeFinancialAccount></cac:PaymentMeans>`)
    .join("\n  ");
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!canAccess(user.role, `/admin/facturi/${(await ctx.params).id}/xml`)) return new NextResponse("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const store = await getTmsStore();
  if (!store) return new NextResponse("Store not configured", { status: 503 });
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") return new NextResponse("Not found", { status: 404 });
  const d = rec.data;
  if (d.docType === "proforma") return new NextResponse("Factura proformă nu se transmite în e-Factura.", { status: 409 });

  const [company, client, original] = await Promise.all([getCompany(store), store.get<ClientData>(d.partnerId), d.stornoOf ? store.get<InvoiceData>(d.stornoOf) : Promise.resolve(null)]);
  const c = client?.data;
  const cc = (c?.address.country ?? "RO").toUpperCase();
  const supplierVat = vatId(company.vatNumber, "RO");
  const customerVat = c?.vatNumber && (c.vatPayer !== false || /^[A-Za-z]{2}/.test(c.vatNumber.trim())) ? vatId(c.vatNumber, cc) : "";

  const groups: VatGroup[] = vatBreakdown(d.lines, d.discount);
  const lineSum = round2(d.lines.reduce((s, l) => s + round2(l.quantity * l.price), 0));
  const allowance = round2(groups.reduce((s, g) => s + g.allowance, 0));
  const net = round2(groups.reduce((s, g) => s + g.net, 0));
  const vat = round2(groups.reduce((s, g) => s + g.vat, 0));
  const total = round2(net + vat);
  const cur = d.currency;
  const fx = cur === "RON" ? 1 : (d.exchangeRate ?? 0);
  const noteText = [d.notes, ...[...new Set(d.lines.map((l) => EXEMPT[vatOf(l.vatKey).code]?.reason))].filter(Boolean)].filter(Boolean).join(" | ");

  const lines = d.lines
    .map((l, i) => {
      const v = vatOf(l.vatKey);
      return `<cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${UNIT_CODE[l.unit] ?? "C62"}">${l.quantity}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${cur}">${amt(round2(l.quantity * l.price))}</cbc:LineExtensionAmount>
    <cac:Item>
      ${l.description ? `<cbc:Description>${esc(l.description)}</cbc:Description>` : ""}
      <cbc:Name>${esc(l.service)}</cbc:Name>
      ${taxCategory(v.code, v.rate, false, "cac:ClassifiedTaxCategory")}
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="${cur}">${l.price}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`;
    })
    .join("\n  ");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1</cbc:CustomizationID>
  <cbc:ID>${esc(rec.number)}</cbc:ID>
  <cbc:IssueDate>${d.issueDate}</cbc:IssueDate>
  <cbc:DueDate>${d.dueDate}</cbc:DueDate>
  <cbc:InvoiceTypeCode>${TYPE_CODE[d.docType]}</cbc:InvoiceTypeCode>
  ${noteText ? `<cbc:Note>${esc(noteText)}</cbc:Note>` : ""}
  <cbc:DocumentCurrencyCode>${cur}</cbc:DocumentCurrencyCode>
  ${cur !== "RON" ? "<cbc:TaxCurrencyCode>RON</cbc:TaxCurrencyCode>" : ""}
  ${d.buyerRef ? `<cbc:BuyerReference>${esc(d.buyerRef)}</cbc:BuyerReference>` : ""}
  ${original ? `<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>${esc(original.number)}</cbc:ID><cbc:IssueDate>${original.data.issueDate}</cbc:IssueDate></cac:InvoiceDocumentReference></cac:BillingReference>` : ""}
  ${d.despatchRef ? `<cac:DespatchDocumentReference><cbc:ID>${esc(d.despatchRef)}</cbc:ID></cac:DespatchDocumentReference>` : ""}
  ${d.contractRef ? `<cac:ContractDocumentReference><cbc:ID>${esc(d.contractRef)}</cbc:ID></cac:ContractDocumentReference>` : ""}
  <cac:AccountingSupplierParty>
    ${party({ name: company.name, addr: company.address, vat: supplierVat, legalId: company.regNumber || company.vatNumber.replace(/^RO/i, ""), email: company.email, phone: company.phone })}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    ${party({ name: c?.name ?? d.partnerName ?? "", addr: c?.address, vat: customerVat, legalId: c?.regNumber || c?.vatNumber?.replace(/\s/g, ""), email: c?.contacts[0]?.accountingEmail || c?.contacts[0]?.email, phone: c?.contacts[0]?.phone })}
  </cac:AccountingCustomerParty>
  ${paymentMeans(d, company.banks)}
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
</Invoice>
`.replace(/\n\s*\n/g, "\n");

  // UBL order inside LegalMonetaryTotal: LineExtension, TaxExclusive, TaxInclusive, AllowanceTotal, PayableAmount (schema sequence)
  const safe = (rec.number ?? id).replace(/[^\w.\-]+/g, "_");
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="factura-${safe}.xml"`,
      "Cache-Control": "private, no-store",
    },
  });
}
