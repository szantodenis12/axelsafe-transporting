import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/admin/kit/client";
import { fmtDate, fmtNum } from "@/lib/tms/format";
import { COUNTRIES, INVOICE_DOC_TYPES, PAYMENT_METHODS, round2, vatOf, type Address, type ClientData, type InvoiceData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { VAT_NOTE, dueAfterSend, vatBreakdown } from "../../shared";

export const metadata: Metadata = { title: "Printare factură" };

const MUTED = "#51607a";
const addr = (a?: Address) => [a?.address, a?.postalCode, a?.city, a?.county, a?.country && a.country !== "RO" ? (COUNTRIES[a.country] ?? a.country) : a?.country ? "România" : undefined].filter(Boolean).join(", ");
const TITLE: Record<string, string> = { invoice: "FACTURĂ", storno: "FACTURĂ STORNO", advance: "FACTURĂ AVANS", proforma: "FACTURĂ PROFORMĂ", self: "AUTOFACTURĂ", debit_note: "NOTĂ DE DEBIT" };

export default async function PrintInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") notFound();
  const d = rec.data;
  const [company, client, original] = await Promise.all([getCompany(store), store.get<ClientData>(d.partnerId), d.stornoOf ? store.get<InvoiceData>(d.stornoOf) : Promise.resolve(null)]);
  const c = client?.data;
  const groups = vatBreakdown(d.lines, d.discount);
  const fx = d.currency === "RON" ? 1 : (d.exchangeRate ?? 0);
  const banks = company.banks.filter((b) => !d.bankIbans.length || d.bankIbans.includes(b.iban));
  const notes = [...new Set(d.lines.map((l) => l.vatKey))].map((k) => VAT_NOTE[k]).filter(Boolean);
  const th = { textAlign: "right" } as const;
  const due = dueAfterSend(d);
  const money = (n: number) => fmtNum(n);

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/facturi/${id}`} className="a-btn"><ArrowLeft size={15} /> Înapoi la factură</Link>
        <PrintButton label="Printează / salvează PDF" />
      </div>
      <div className="a-doc">
        <header style={{ display: "flex", justifyContent: "space-between", gap: 24, borderBottom: `2px solid #0b1528`, paddingBottom: 12 }}>
          <div style={{ fontSize: "9pt", lineHeight: 1.5 }}>
            <p style={{ fontSize: "13pt", fontWeight: 700 }}>{company.name}</p>
            <p>CUI: {company.vatNumber}{company.regNumber ? ` · Reg. Com.: ${company.regNumber}` : ""}</p>
            {company.shareCapital ? <p>Capital social: {company.shareCapital}</p> : null}
            <p>{addr(company.address)}</p>
            <p style={{ color: MUTED }}>{[company.email, company.phone, company.website].filter(Boolean).join(" · ")}</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ fontSize: "18pt", fontWeight: 800, letterSpacing: "0.02em" }}>{TITLE[d.docType] ?? INVOICE_DOC_TYPES[d.docType]}</p>
            <table style={{ width: "auto", marginLeft: "auto", marginTop: 4, fontSize: "9pt" }}>
              <tbody>
                <tr><td style={{ border: 0, color: MUTED }}>Serie / Număr</td><td style={{ border: 0, fontWeight: 700 }}>{rec.number}</td></tr>
                <tr><td style={{ border: 0, color: MUTED }}>Data emiterii</td><td style={{ border: 0 }}>{fmtDate(d.issueDate)}</td></tr>
                <tr><td style={{ border: 0, color: MUTED }}>Data scadenței</td><td style={{ border: 0 }}>{fmtDate(due)}</td></tr>
                {d.sentDate ? <tr><td style={{ border: 0, color: MUTED }}>Data expedierii</td><td style={{ border: 0 }}>{fmtDate(d.sentDate)}</td></tr> : null}
                <tr><td style={{ border: 0, color: MUTED }}>Moneda</td><td style={{ border: 0 }}>{d.currency}</td></tr>
              </tbody>
            </table>
          </div>
        </header>

        <section style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14, fontSize: "9.5pt" }}>
          <div style={{ border: "1px solid #c9d2df", padding: "8px 10px" }}>
            <p style={{ fontSize: "7.5pt", textTransform: "uppercase", letterSpacing: "0.06em", color: MUTED }}>Furnizor</p>
            <p style={{ fontWeight: 700 }}>{company.name}</p>
            <p>CUI: {company.vatNumber}</p>
            {company.regNumber ? <p>Reg. Com.: {company.regNumber}</p> : null}
            <p>{addr(company.address)}</p>
            {banks.map((b) => <p key={b.iban} style={{ fontSize: "8.5pt" }}>IBAN {b.currency ? `(${b.currency}) ` : ""}<b>{b.iban}</b>{b.bank ? ` — ${b.bank}` : ""}</p>)}
          </div>
          <div style={{ border: "1px solid #c9d2df", padding: "8px 10px" }}>
            <p style={{ fontSize: "7.5pt", textTransform: "uppercase", letterSpacing: "0.06em", color: MUTED }}>Client</p>
            <p style={{ fontWeight: 700 }}>{c?.name ?? d.partnerName}</p>
            {c?.vatNumber ? <p>CUI / VAT: {c.vatNumber}</p> : null}
            {c?.regNumber ? <p>Reg. Com.: {c.regNumber}</p> : null}
            <p>{addr(c?.address)}</p>
          </div>
        </section>

        {original ? <p style={{ marginTop: 8, fontSize: "9pt" }}>Storno la factura <b>{original.number}</b> din {fmtDate(original.data.issueDate)}.</p> : null}
        {d.buyerRef || d.contractRef || d.despatchRef ? (
          <p style={{ marginTop: 6, fontSize: "8.5pt", color: MUTED }}>
            {[d.buyerRef && `Ref. cumpărător: ${d.buyerRef}`, d.contractRef && `Contract: ${d.contractRef}`, d.despatchRef && `Aviz: ${d.despatchRef}`].filter(Boolean).join(" · ")}
          </p>
        ) : null}

        <table style={{ marginTop: 12, fontSize: "9pt" }}>
          <thead>
            <tr>
              <th style={{ width: 26 }}>Nr.</th>
              <th>Denumirea serviciilor</th>
              <th style={{ width: 52 }}>U.M.</th>
              <th style={{ ...th, width: 44 }}>Cant.</th>
              <th style={{ ...th, width: 74 }}>Preț unitar ({d.currency})</th>
              <th style={{ ...th, width: 78 }}>Valoare ({d.currency})</th>
              <th style={{ ...th, width: 56 }}>Cota TVA</th>
              <th style={{ ...th, width: 70 }}>TVA ({d.currency})</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => {
              const net = round2(l.quantity * l.price);
              const v = vatOf(l.vatKey);
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><b>{l.service}</b>{l.description ? <><br /><span style={{ color: MUTED }}>{l.description}</span></> : null}</td>
                  <td>{l.unit}</td>
                  <td style={th}>{fmtNum(l.quantity, Number.isInteger(l.quantity) ? 0 : 2)}</td>
                  <td style={th}>{money(l.price)}</td>
                  <td style={th}>{money(net)}</td>
                  <td style={th}>{v.code === "S" ? `${v.rate}%` : `0% (${v.code})`}</td>
                  <td style={th}>{money(round2((net * v.rate) / 100))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <section style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 14, marginTop: 12, fontSize: "9pt" }}>
          <div>
            <table>
              <thead>
                <tr><th>Cota TVA</th><th style={th}>Bază impozabilă ({d.currency})</th><th style={th}>TVA ({d.currency})</th>{d.currency !== "RON" && fx > 0 ? <th style={th}>TVA (RON)</th> : null}</tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.key}>
                    <td>{g.code === "S" ? `${g.rate}%` : `0% (${g.code})`}</td>
                    <td style={th}>{money(g.net)}</td>
                    <td style={th}>{money(g.vat)}</td>
                    {d.currency !== "RON" && fx > 0 ? <td style={th}>{money(round2(g.vat * fx))}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
            {notes.length ? <p style={{ marginTop: 8, fontWeight: 700 }}>{notes.join(" · ")}</p> : null}
          </div>
          <table>
            <tbody>
              {d.discount ? <tr><td>Discount</td><td style={th}>{d.discount.mode === "percent" ? `${fmtNum(d.discount.value)}%` : `${money(d.discount.value)} ${d.currency}`}</td></tr> : null}
              <tr><td>Total fără TVA</td><td style={th}>{money(d.totals.net)} {d.currency}</td></tr>
              <tr><td>Total TVA</td><td style={th}>{money(d.totals.vat)} {d.currency}</td></tr>
              <tr><td style={{ fontWeight: 800, background: "#eef2f7" }}>TOTAL DE PLATĂ</td><td style={{ ...th, fontWeight: 800, background: "#eef2f7", fontSize: "11pt" }}>{money(d.totals.total)} {d.currency}</td></tr>
              {d.currency !== "RON" && fx > 0 ? (
                <>
                  <tr><td>Curs BNR (1 {d.currency})</td><td style={th}>{fmtNum(fx, 4)} RON</td></tr>
                  <tr><td>Total fără TVA în RON</td><td style={th}>{money(round2(d.totals.net * fx))} RON</td></tr>
                  <tr><td>TVA în RON</td><td style={th}>{money(round2(d.totals.vat * fx))} RON</td></tr>
                  <tr><td>Total în RON</td><td style={th}>{money(round2(d.totals.total * fx))} RON</td></tr>
                </>
              ) : null}
            </tbody>
          </table>
        </section>

        <section style={{ marginTop: 12, fontSize: "9pt" }}>
          <p><span style={{ color: MUTED }}>Modalitate de plată:</span> {PAYMENT_METHODS[d.paymentMethod]}</p>
          {d.notes ? <p style={{ marginTop: 6, whiteSpace: "pre-line" }}>{d.notes}</p> : null}
          {d.issuedBy ? <p style={{ marginTop: 6, color: MUTED }}>Întocmit de: {d.issuedBy}</p> : null}
        </section>

        <p style={{ marginTop: 24, borderTop: "1px solid #c9d2df", paddingTop: 8, fontSize: "8pt", color: MUTED, textAlign: "center" }}>
          Factură circulă fără semnătură și ștampilă conform art. 319 alin. (29) din Codul fiscal.
          {d.docType === "proforma" ? " Document proformă — nu constituie document fiscal." : ""}
        </p>
      </div>
    </>
  );
}
