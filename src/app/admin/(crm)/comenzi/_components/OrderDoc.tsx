import type { ReactNode } from "react";
import { DocLogo, DocStyles } from "@/components/admin/docs/DocStyles";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { COUNTRIES, PAY_BY, PAYMENT_TERMS_MODE, type Address, type Cargo, type CompanySettings, type OrderData, type PartnerBase, type PaymentTermsMode, type Stop } from "@/lib/tms/kinds";
import { stopAddress } from "./texts";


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
        <div className={stampUrl ? "od-sign st" : "od-sign"}>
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
export function OrderDoc({ kind, number, order, company, partner, terms, qrSvg, uploadHref, stampSrc }: { kind: "carrier" | "client"; number?: string; order: OrderData; company: CompanySettings; partner: PartnerBase | null; terms: string; qrSvg?: string; uploadHref?: string; stampSrc?: string | null }) {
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
  const stampUrl = stampSrc ?? undefined;
  const title = isCarrier ? "COMANDA DE TRANSPORT RUTIER SERIE/NUMĂR:" : "CONFIRMARE COMANDĂ SERIE/NUMĂR:";
  const priceText = t.price != null ? `${fmtMoney(t.price, t.currency)}${t.vatRate ? " + TVA" : ""}` : "—";

  return (
    <div className="a-doc od">
      <DocStyles />

      <section className="od-page">
        <div className="od-top">
          <DocLogo />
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
