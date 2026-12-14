import type { ReactNode } from "react";
import { AxelWordmark } from "@/components/ui/Logo";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { COUNTRIES, PAY_BY, PAYMENT_TERMS_MODE, type Address, type Cargo, type CompanySettings, type OrderData, type PartnerBase, type PaymentTermsMode, type Stop } from "@/lib/tms/kinds";
import { stopAddress } from "./texts";

/* Print styles live next to the markup so the document looks the same in every admin theme (always light). */
const CSS = `
.a-doc.od{background:#fff;color:#111827;width:210mm;min-height:0;padding:0;margin:0 auto;font-size:8.6pt;line-height:1.35;font-family:Arial,Helvetica,sans-serif}
.od-page{position:relative;box-sizing:border-box;width:210mm;height:297mm;padding:9mm 11mm 8mm;display:flex;flex-direction:column;overflow:hidden;background:#fff}
.od-page + .od-page{border-top:1px dashed #cbd2dc}
.a-doc.od table{border-collapse:collapse;width:100%}
.a-doc.od th,.a-doc.od td{border:1px solid #9ca3af;padding:3px 6px;text-align:left;vertical-align:top;font-size:8.6pt;letter-spacing:0;text-transform:none}
.a-doc.od th{background:#e5e7eb;font-weight:700;text-transform:uppercase;font-size:8pt;letter-spacing:.04em}
.a-doc.od .od-gap{margin-top:3mm}
.od-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8mm}
.od-logo{width:52mm;color:#0b1528}
.od-logo small{display:flex;justify-content:space-between;margin-top:6px;font-size:6.2pt;font-weight:500;line-height:1;color:#374151}
.od-qr{width:34mm;text-align:center;font-size:7.2pt;line-height:1.25}
.od-qr .box{width:32mm;height:32mm;margin:0 auto 1.5mm}
.od-qr .box svg{display:block;width:100%;height:100%}
.od-qr a{color:#1d4ed8;text-decoration:underline}
.od-cols{display:grid;grid-template-columns:1fr 1fr;gap:2mm 8mm;margin-top:4mm}
.od-co b.n{display:block;font-size:10pt;margin-bottom:1px}
.od-co div{font-size:8.4pt}
.od-co .l{color:#4b5563}
.od-title{display:flex;align-items:center;justify-content:space-between;gap:4mm;margin-top:4mm}
.od-title .t{font-weight:700;font-size:10pt;letter-spacing:.02em}
.od-title .c{display:flex;gap:3mm}
.od-title .c span{border:1px solid #6b7280;padding:2px 10px;font-weight:700;font-size:10pt;min-width:22mm;text-align:center}
.od-red{color:#c81e1e;font-weight:700}
.od-foot{margin-top:auto;display:grid;grid-template-columns:1fr auto 1fr;gap:6mm;align-items:end;padding-top:4mm}
.od-sign{height:24mm;border:1px solid #9ca3af;margin-top:1.5mm;display:flex;padding:2px 6px;color:#9ca3af;font-size:7.5pt;box-sizing:border-box;align-items:flex-end}
.od-sign img{max-height:100%;max-width:100%;object-fit:contain;margin:auto}
.od-pg{font-size:8pt;color:#374151;text-align:center}
.od-h{text-align:center;font-weight:700;font-size:10.5pt;margin:4mm 0 2.5mm;letter-spacing:.03em}
.od-terms{font-size:7.6pt;line-height:1.24;text-align:justify}
.od-terms .sh{font-weight:700;margin-top:1.8mm;font-size:8pt}
.od-terms .li{padding-left:3mm;text-indent:-3mm;margin-top:.7mm}
.od-terms .p{margin-top:.7mm}
@media screen and (max-width:860px){.a-doc.od{width:210mm;overflow-x:auto}}
@media print{
  .a-doc.od{width:210mm;margin:0;padding:0;box-shadow:none}
  .od-page{height:296.5mm;break-inside:avoid}
  .od-page + .od-page{border-top:0;break-before:page}
}
`;

const COUNTRY_NAME = (c?: string) => (c ? (COUNTRIES[c] ?? c) : "");
const cc = (c?: string) => (c ? c.toUpperCase() : "");

function Company({ name, vat, reg, a, lines }: { name: string; vat?: string; reg?: string; a: Address; lines: (string | undefined)[] }) {
  return (
    <div className="od-co">
      <b className="n">{name}</b>
      <div>
        CUI/CIF: {vat ?? "—"}
        {"     "}Nr. Reg. Comerțului: {reg ?? "—"}
      </div>
      <div>
        <span className="l">Adresă:</span> {a.address ?? ""}
      </div>
      <div>
        <span className="l">Localitate / Sector / Județ:</span> {[a.city, a.county].filter(Boolean).join(", ")}
      </div>
      <div>
        <span className="l">Țara:</span> {COUNTRY_NAME(a.country)}
      </div>
      {lines.filter(Boolean).map((l, i) => (
        <div key={i}>{l}</div>
      ))}
    </div>
  );
}

const point = (s?: Stop) => (s ? `${s.postalCode || s.city || "—"}${s.country ? ` (${cc(s.country)})` : ""}` : "—");

const whenCell = (s: Stop) => {
  const a = [s.date ? fmtDate(s.date) : "", s.time ?? ""].filter(Boolean).join(" / ");
  const b = [s.dateTo && s.dateTo !== s.date ? fmtDate(s.dateTo) : "", s.timeTo ?? ""].filter(Boolean).join(" / ");
  return b ? `${a} – ${b}` : a || "—";
};

const MODE_TEXT: Partial<Record<PaymentTermsMode, string>> = {
  original_docs: "de la primirea documentelor în original",
  scanned_docs: "de la primirea documentelor scanate / e-mail",
  invoicing: "de la facturare",
  unloading: "de la descărcare",
  loading: "de la încărcare",
  before_unloading: "înainte de descărcare",
  month_end: "de la sfârșitul lunii",
};

function paymentText(t: OrderData["carrier"]): ReactNode {
  const mode = t.paymentMode;
  const working = mode === "working_days";
  const modeText = mode && !working ? (MODE_TEXT[mode] ?? PAYMENT_TERMS_MODE[mode].toLowerCase()) : "";
  return (
    <>
      Termenul de plată este de <b>{t.paymentTermDays} {working ? "zile lucrătoare" : "zile"}</b>
      {modeText ? ` ${modeText}` : ""}
      {t.payBy ? ` prin ${PAY_BY[t.payBy]}` : ""}
    </>
  );
}

function Terms({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return (
    <div className="od-terms">
      {lines.map((l, i) =>
        l.startsWith("- ") ? (
          <div key={i} className="li">
            • {l.slice(2)}
          </div>
        ) : l.endsWith(":") && l.length < 80 ? (
          <div key={i} className="sh">
            {l}
          </div>
        ) : (
          <div key={i} className="p">
            {l}
          </div>
        ),
      )}
    </div>
  );
}

function CargoBlock({ c }: { c: Cargo }) {
  const yn = (v?: boolean) => (v ? "DA" : "NU");
  const parts: string[] = [
    `Tip marfă: ${c.type ?? "—"}`,
    `Mod de ambalare: ${c.packaging ?? "—"}`,
    `Cant.: ${c.quantity ?? "—"}`,
    `Greutate: ${c.weightKg != null ? `${c.weightKg} kg` : "—"}`,
    `Volum: ${c.volumeM3 != null ? `${c.volumeM3} m³` : "—"}`,
    `Metri de podea: ${c.ldm != null ? `${String(c.ldm).replace(".", ",")} m` : "—"}`,
    `Încărcare cu rampe: ${yn(c.ramp)}`,
    `Schimb de paleți: ${yn(c.palletExchange)}`,
  ];
  if (c.adrClass && c.adrClass !== "Fără") parts.push(`ADR: ${c.adrClass}`);
  return (
    <tr>
      <td>
        <div>{parts.join(";   ")}</div>
        <div>
          Descriere marfă: {c.description ?? "—"}
          {c.reference ? ` (ref. ${c.reference})` : ""}
        </div>
      </td>
    </tr>
  );
}

function StopsTable({ title, stops }: { title: string; stops: Stop[] }) {
  return (
    <table className="od-gap">
      <thead>
        <tr>
          <th colSpan={3}>{title}</th>
        </tr>
        <tr>
          <th style={{ width: "22%", fontWeight: 600 }}>Data/ora</th>
          <th style={{ fontWeight: 600 }}>Locație</th>
          <th style={{ width: "24%", fontWeight: 600 }}>Referință</th>
        </tr>
      </thead>
      <tbody>
        {stops.length ? (
          stops.map((s, i) => (
            <tr key={i}>
              <td>{whenCell(s)}</td>
              <td>
                {s.company ? <b>{s.company}</b> : null}
                <div>
                  Address: {stopAddress(s) || "—"}
                  {s.gps ? ` / GPS: ${s.gps}` : ""}
                </div>
                {s.contact ? <div>Contact: {s.contact}</div> : null}
                {s.notes ? <div style={{ color: "#4b5563" }}>{s.notes}</div> : null}
              </td>
              <td>{s.reference ?? ""}</td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan={3}>—</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function TitleRow({ title, number, date }: { title: string; number?: string; date: string }) {
  return (
    <div className="od-title">
      <span className="t">{title}</span>
      <span className="c">
        <span>{number ?? "—"}</span>
        <span>{fmtDate(date)}</span>
      </span>
    </div>
  );
}

function Footer({ company, otherName, page, stampUrl }: { company: CompanySettings; otherName: string; page: number; stampUrl?: string }) {
  return (
    <div className="od-foot">
      <div>
        <b>{company.name.toUpperCase()}</b>
        <div className="od-sign">
          {stampUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={stampUrl} alt="Ștampila companiei" />
          ) : (
            "L.S."
          )}
        </div>
      </div>
      <div className="od-pg">Pagina {page} din 2</div>
      <div>
        <b>{otherName.toUpperCase()}</b>
        <div className="od-sign" />
      </div>
    </div>
  );
}

/** "Comandă de transport" (to the carrier) and "Confirmare comandă" (to the client): two A4 pages, modelled on the Quick Cargo order. */
export function OrderDoc({ kind, number, order, company, partner, terms, qrSvg, uploadHref }: { kind: "carrier" | "client"; number?: string; order: OrderData; company: CompanySettings; partner: PartnerBase | null; terms: string; qrSvg?: string; uploadHref?: string }) {
  const t = kind === "carrier" ? order.carrier : order.client;
  const isCarrier = kind === "carrier";
  const loads = order.stops.filter((s) => s.kind === "load");
  const unloads = order.stops.filter((s) => s.kind === "unload");
  const from = loads[0] ?? order.stops[0];
  const to = unloads[unloads.length - 1] ?? order.stops[order.stops.length - 1];
  const route = order.stops.length ? `${point(from)} - ${point(to)}` : `${order.route?.from ?? "—"} - ${order.route?.to ?? "—"}`;
  const v = order.vehicle;
  const truck = [v.truckType, [v.plate, v.trailerPlate].filter(Boolean).join(" - "), v.driverName, v.driverPhone].filter(Boolean).join(" -- ") || "—";
  const load = order.cargo.some((c) => c.load === "LTL") ? "LTL" : "FTL";

  const contact = partner?.contacts.find((c) => c.name && c.name === t.contactName) ?? partner?.contacts[0];
  const contactName = contact?.name ?? t.contactName;
  const contactPhone = contact?.mobile || contact?.phone;
  const partnerName = partner?.name ?? (isCarrier ? "Transportator" : "Client");

  const corr = company.correspondence;
  const corrText = corr ? [corr.address, corr.city, corr.county].filter(Boolean).join(", ") : "";
  const stampUrl = company.stampPath ? `/admin/fisiere?path=${encodeURIComponent(company.stampPath)}` : undefined;
  const title = isCarrier ? "COMANDA DE TRANSPORT RUTIER SERIE/NUMĂR:" : "CONFIRMARE COMANDĂ SERIE/NUMĂR:";
  const priceText = t.price != null ? `${fmtMoney(t.price, t.currency)}${t.vatRate ? " + TVA" : ""}` : "—";

  return (
    <div className="a-doc od">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      <section className="od-page">
        <div className="od-top">
          <div className="od-logo">
            <AxelWordmark className="h-auto w-full" title="AXEL" />
            <small>
              {"SAFE TRANSPORTING".split("").map((c, i) => (
                <span key={i}>{c === " " ? " " : c}</span>
              ))}
            </small>
          </div>
          {isCarrier && qrSvg && uploadHref ? (
            <div className="od-qr">
              <div className="box" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <a href={uploadHref}>Adaugă documentele comenzii printr-un click aici.</a>
            </div>
          ) : null}
        </div>

        <div className="od-cols">
          <Company name={company.name} vat={company.vatNumber} reg={company.regNumber} a={company.address} lines={[company.contactPerson, [company.contactPhone ?? company.phone, company.email].filter(Boolean).join(" / ")]} />
          <Company name={partnerName} vat={partner?.vatNumber} reg={partner?.regNumber} a={partner?.address ?? {}} lines={[contactName, [contactPhone, contact?.email].filter(Boolean).join(" / ") || undefined]} />
          <div className="od-co">
            {corrText ? (
              <>
                <div className="l">Adrese corespondență:</div>
                <div>{corrText}</div>
              </>
            ) : null}
          </div>
          <div className="od-co" style={{ textAlign: "right" }}>
            {isCarrier ? (
              <div>
                <b>TIP DE ÎNCĂRCARE:</b> <span className="od-red">{load}</span>
              </div>
            ) : null}
          </div>
        </div>

        <TitleRow title={title} number={number} date={order.date} />

        <table className="od-gap">
          <thead>
            <tr>
              <th style={{ width: isCarrier ? "34%" : "100%" }}>Rută</th>
              {isCarrier ? <th>Date camion</th> : null}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{route}</td>
              {isCarrier ? <td>{truck}</td> : null}
            </tr>
          </tbody>
        </table>

        <table className="od-gap">
          <thead>
            <tr>
              <th>Descriere marfă</th>
            </tr>
          </thead>
          <tbody>
            {order.cargo.length ? (
              order.cargo.map((c, i) => <CargoBlock key={i} c={c} />)
            ) : (
              <tr>
                <td>—</td>
              </tr>
            )}
          </tbody>
        </table>

        <StopsTable title="Detalii încărcare" stops={loads} />
        <StopsTable title="Detalii descărcare" stops={unloads} />

        <table className="od-gap">
          <thead>
            <tr>
              <th>{isCarrier ? "Preț agreat" : "Preț transport"}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <b>{priceText}</b>
                {t.priceInfo ? <span style={{ color: "#4b5563" }}> · {t.priceInfo}</span> : null}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="od-gap">
          <thead>
            <tr>
              <th>Modalitate plată</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{paymentText(t)}</td>
            </tr>
          </tbody>
        </table>

        {t.extraInfo || order.notes ? (
          <table className="od-gap">
            <thead>
              <tr>
                <th>Informații adiționale</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{[t.extraInfo, order.notes].filter(Boolean).join(" · ")}</td>
              </tr>
            </tbody>
          </table>
        ) : null}

        <Footer company={company} otherName={partnerName} page={1} stampUrl={stampUrl} />
      </section>

      <section className="od-page">
        <TitleRow title={title} number={number} date={order.date} />
        <div className="od-h">{isCarrier ? "OBLIGAȚIILE PĂRȚILOR" : "TERMENI ȘI CONDIȚII"}</div>
        <Terms text={terms} />
        <Footer company={company} otherName={partnerName} page={2} stampUrl={stampUrl} />
      </section>
    </div>
  );
}
