import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocLogo, DocStyles } from "@/components/admin/docs/DocStyles";
import { fmtDate, fmtNum } from "@/lib/tms/format";
import { COUNTRIES, INVOICE_DOC_TYPES, PAYMENT_METHODS, round2, vatOf, type Address, type ClientData, type InvoiceData, type OrderData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { getStampSrc } from "@/lib/tms/stamp";
import { tms } from "@/lib/tms/store";
import { PrintToolbar } from "../../../comenzi/_components/DocFrame";
import { VAT_NOTE, dueAfterSend, vatBreakdown } from "../../shared";

export const metadata: Metadata = { title: "Printare factură" };

/* Invoice-only layout, on top of the shared document styles (DocStyles). */
const CSS = `
.a-doc.od.inv{height:auto;min-height:297mm;padding:9mm 11mm 8mm;display:flex;flex-direction:column;box-sizing:border-box}
.inv .r{text-align:right}
.inv .sub{color:#4b5563;font-size:7.6pt}
.inv tr{break-inside:avoid}
.inv-box{border:1px solid #6b7280;min-width:64mm}
.inv-box .h{background:#e5e7eb;font-weight:700;font-size:11pt;letter-spacing:.04em;text-align:center;padding:3px 8px;border-bottom:1px solid #6b7280}
.inv-box table td{border:0;padding:1px 8px;font-size:8.4pt}
.inv-box table td:first-child{color:#4b5563;white-space:nowrap}
.inv-box table td:last-child{text-align:right;font-weight:700}
.inv-tot td{padding:2px 6px}
.inv-total td{background:#e5e7eb;font-weight:700}
.inv-total td:last-child{font-size:11pt}
.inv-break{break-inside:avoid}
.inv-foot{margin-top:auto;padding-top:5mm;display:grid;grid-template-columns:1fr 1fr;gap:6mm;align-items:end;break-inside:avoid}
.inv-foot img{width:32mm;height:auto;display:block}
.inv-note{font-size:7.4pt;color:#4b5563;margin-top:2mm}
@media print{
  /* margins live inside the paper (like the transport order): browser-painted page margins follow the dark theme */
  @page{size:A4;margin:0}
  .a-doc.od.inv{padding:9mm 11mm 12mm;min-height:297mm}
}
`;

const addr = (a?: Address) => [a?.address, a?.postalCode, a?.city, a?.county, a?.country && a.country !== "RO" ? (COUNTRIES[a.country] ?? a.country) : a?.country ? "România" : undefined].filter(Boolean).join(", ");
const TITLE: Record<string, string> = { invoice: "FACTURĂ", storno: "FACTURĂ STORNO", advance: "FACTURĂ AVANS", proforma: "FACTURĂ PROFORMĂ", self: "AUTOFACTURĂ", debit_note: "NOTĂ DE DEBIT" };

export default async function PrintInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") notFound();
  const d = rec.data;
  const [company, client, original, orders, stampSrc] = await Promise.all([
    getCompany(store),
    store.get<ClientData>(d.partnerId),
    d.stornoOf ? store.get<InvoiceData>(d.stornoOf) : Promise.resolve(null),
    d.orderIds.length ? store.getMany<OrderData>(d.orderIds) : Promise.resolve([]),
    getStampSrc(store),
  ]);
  const c = client?.data;
  const groups = vatBreakdown(d.lines, d.discount);
  const fx = d.currency === "RON" ? 1 : (d.exchangeRate ?? 0);
  const foreign = d.currency !== "RON" && fx > 0;
  const banks = company.banks.filter((b) => !d.bankIbans.length || d.bankIbans.includes(b.iban));
  const notes = [...new Set(d.lines.map((l) => l.vatKey))].map((k) => VAT_NOTE[k]).filter(Boolean);
  const due = dueAfterSend(d);
  const money = (n: number) => fmtNum(n);
  const cur = d.currency;
  const title = TITLE[d.docType] ?? INVOICE_DOC_TYPES[d.docType];
  const orderNos = orders.map((o) => o.number).filter(Boolean).join(", ");
  const refs = [d.buyerRef && `Ref. cumpărător: ${d.buyerRef}`, d.contractRef && `Contract: ${d.contractRef}`, d.despatchRef && `Aviz: ${d.despatchRef}`, orderNos && `Comenzi: ${orderNos}`].filter(Boolean).join(" · ");
  const payments = d.payments ?? [];
  const contact = [company.email, company.phone].filter(Boolean).join(" / ");
  const vatText = (code: string, rate: number) => (code === "S" ? `${rate}%` : `0% (${code})`);

  return (
    <>
      <PrintToolbar backHref={`/admin/facturi/${id}`} backLabel="Înapoi la factură" title={`${title} ${rec.number ?? ""}`} />
      <div className="a-doc od inv">
        <DocStyles extra={CSS} />

        <div className="od-top">
          <DocLogo />
          <div className="inv-box">
            <div className="h">{title}</div>
            <table>
              <tbody>
                <tr><td>Serie / Nr.</td><td>{rec.number ?? "—"}</td></tr>
                <tr><td>Data emiterii</td><td>{fmtDate(d.issueDate)}</td></tr>
                <tr><td>Data scadenței</td><td>{fmtDate(due)}</td></tr>
                <tr><td>Moneda</td><td>{cur}</td></tr>
                {d.sentDate ? <tr><td>Data expedierii</td><td>{fmtDate(d.sentDate)}</td></tr> : null}
                {d.awb ? <tr><td>AWB</td><td>{d.awb}</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="od-cols">
          <div className="od-co">
            <div className="l" style={{ fontWeight: 700, textTransform: "uppercase" }}>Furnizor</div>
            <b className="n">{company.name}</b>
            <div>CUI/CIF: {company.vatNumber || "—"}{"     "}Nr. Reg. Com.: {company.regNumber || "—"}</div>
            {company.shareCapital ? <div>Capital social: {company.shareCapital}</div> : null}
            <div>{addr(company.address)}</div>
            {banks.map((b) => <div key={b.iban}>IBAN{b.currency ? ` (${b.currency})` : ""}: <b>{b.iban}</b>{b.bank ? ` — ${b.bank}` : ""}</div>)}
            {contact ? <div>{contact}</div> : null}
          </div>
          <div className="od-co">
            <div className="l" style={{ fontWeight: 700, textTransform: "uppercase" }}>Client</div>
            <b className="n">{c?.name ?? d.partnerName ?? "—"}</b>
            <div>CUI/VAT: {c?.vatNumber || "—"}{c?.regNumber ? `     Nr. Reg. Com.: ${c.regNumber}` : ""}</div>
            <div>{addr(c?.address) || "—"}</div>
          </div>
        </div>

        {original ? <div className="od-gap" style={{ fontSize: "8.6pt" }}>Storno la factura <b>{original.number}</b> din {fmtDate(original.data.issueDate)}.</div> : null}
        {refs ? <div className="od-gap sub">{refs}</div> : null}

        <table className="od-gap">
          <thead>
            <tr>
              <th style={{ width: "6mm" }}>Nr.</th>
              <th>Denumire</th>
              <th style={{ width: "13mm" }}>U.M.</th>
              <th className="r" style={{ width: "13mm" }}>Cant.</th>
              <th className="r" style={{ width: "21mm" }}>Preț unitar ({cur})</th>
              <th className="r" style={{ width: "22mm" }}>Valoare ({cur})</th>
              <th className="r" style={{ width: "15mm" }}>Cota TVA</th>
              <th className="r" style={{ width: "19mm" }}>TVA ({cur})</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => {
              const net = round2(l.quantity * l.price);
              const v = vatOf(l.vatKey);
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><b>{l.service}</b>{l.description ? <div className="sub" style={{ whiteSpace: "pre-line" }}>{l.description}</div> : null}</td>
                  <td>{l.unit}</td>
                  <td className="r">{fmtNum(l.quantity, Number.isInteger(l.quantity) ? 0 : 2)}</td>
                  <td className="r">{money(l.price)}</td>
                  <td className="r">{money(net)}</td>
                  <td className="r">{vatText(v.code, v.rate)}</td>
                  <td className="r">{money(round2((net * v.rate) / 100))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="od-gap inv-break" style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr", gap: "6mm" }}>
          <div>
            <table>
              <thead>
                <tr>
                  <th>Cota TVA</th>
                  <th className="r">Bază ({cur})</th>
                  <th className="r">TVA ({cur})</th>
                  {foreign ? <th className="r">TVA (RON)</th> : null}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.key}>
                    <td>{vatText(g.code, g.rate)}</td>
                    <td className="r">{money(g.net)}</td>
                    <td className="r">{money(g.vat)}</td>
                    {foreign ? <td className="r">{money(round2(g.vat * fx))}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
            {notes.length ? <div style={{ marginTop: "2mm", fontWeight: 700 }}>{notes.join(" · ")}</div> : null}
          </div>
          <table className="inv-tot">
            <tbody>
              {d.discount ? <tr><td>Discount</td><td className="r">{d.discount.mode === "percent" ? `${fmtNum(d.discount.value)}%` : `${money(d.discount.value)} ${cur}`}</td></tr> : null}
              <tr><td>Total fără TVA</td><td className="r">{money(d.totals.net)} {cur}</td></tr>
              <tr><td>TVA</td><td className="r">{money(d.totals.vat)} {cur}</td></tr>
              <tr className="inv-total"><td>TOTAL DE PLATĂ</td><td className="r">{money(d.totals.total)} {cur}</td></tr>
              {foreign ? (
                <>
                  <tr><td>Curs BNR (1 {cur})</td><td className="r">{fmtNum(fx, 4)} RON</td></tr>
                  <tr><td>Total fără TVA în RON</td><td className="r">{money(round2(d.totals.net * fx))} RON</td></tr>
                  <tr><td>TVA în RON</td><td className="r">{money(round2(d.totals.vat * fx))} RON</td></tr>
                  <tr><td>Total în RON</td><td className="r">{money(round2(d.totals.total * fx))} RON</td></tr>
                </>
              ) : null}
            </tbody>
          </table>
        </div>

        <table className="od-gap inv-break">
          <thead><tr><th>Modalitate de plată</th></tr></thead>
          <tbody>
            <tr>
              <td>
                {PAYMENT_METHODS[d.paymentMethod]}
                {banks.map((b) => <div key={b.iban}>IBAN{b.currency ? ` (${b.currency})` : ""}: <b>{b.iban}</b>{b.bank ? ` — ${b.bank}` : ""}{b.swift ? ` · SWIFT ${b.swift}` : ""}</div>)}
                <div>Termen de plată: <b>{d.dueDays} zile</b> (scadență {fmtDate(due)})</div>
              </td>
            </tr>
          </tbody>
        </table>

        {d.notes ? (
          <table className="od-gap inv-break">
            <thead><tr><th>Observații</th></tr></thead>
            <tbody><tr><td style={{ whiteSpace: "pre-line" }}>{d.notes}</td></tr></tbody>
          </table>
        ) : null}

        {payments.length ? (
          <table className="od-gap inv-break">
            <thead><tr><th>Încasări înregistrate</th><th className="r" style={{ width: "30mm" }}>Suma ({cur})</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>{fmtDate(p.date)} · {PAYMENT_METHODS[p.method]}{p.receiptNumber ? ` · chitanța ${p.receiptNumber}` : ""}{p.note ? ` · ${p.note}` : ""}</td>
                  <td className="r">{money(p.amount)}</td>
                </tr>
              ))}
              <tr><td><b>Rest de plată</b></td><td className="r"><b>{money(round2(d.totals.total - d.paid))}</b></td></tr>
            </tbody>
          </table>
        ) : null}

        <div className="inv-foot">
          <div>
            {d.issuedBy ? <div>Întocmit de: <b>{d.issuedBy}</b></div> : null}
            <div style={{ marginTop: "1.5mm" }}><b>{company.name.toUpperCase()}</b></div>
            {stampSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={stampSrc} alt="Ștampila companiei" />
            ) : (
              <div className="od-sign" style={{ width: "40mm" }}>L.S.</div>
            )}
          </div>
          <div className="inv-note" style={{ textAlign: "right" }}>
            Factura circulă fără semnătură și ștampilă conform art. 319 alin. (29) din Codul fiscal.
            {d.docType === "proforma" ? <div>Document proformă — nu constituie document fiscal.</div> : null}
          </div>
        </div>
      </div>
    </>
  );
}
