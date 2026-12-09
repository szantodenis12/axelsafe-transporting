import type { ReactNode } from "react";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { PAY_BY, PAYMENT_TERMS_MODE, TRANSPORT_TYPES, type CompanySettings, type OrderData, type PartnerBase } from "@/lib/tms/kinds";
import { cargoLine, stopAddress, stopWhen } from "./texts";

const small = "text-[8.5pt]";

function Party({ title, name, lines }: { title: string; name: string; lines: (string | undefined)[] }) {
  return (
    <td style={{ width: "50%" }}>
      <div className="text-[7.5pt] font-bold uppercase tracking-wide opacity-60">{title}</div>
      <div className="text-[10.5pt] font-bold">{name}</div>
      {lines.filter(Boolean).map((l, i) => (
        <div key={i} className={small}>
          {l}
        </div>
      ))}
    </td>
  );
}

export function companyLines(c: CompanySettings) {
  return [
    [c.address.address, c.address.postalCode, c.address.city, c.address.county].filter(Boolean).join(", "),
    `CUI: ${c.vatNumber}${c.regNumber ? ` · Reg. Com.: ${c.regNumber}` : ""}`,
    [c.phone, c.email].filter(Boolean).join(" · "),
    c.banks[0] ? `${c.banks[0].iban}${c.banks[0].bank ? ` · ${c.banks[0].bank}` : ""}` : undefined,
  ];
}

export function partnerLines(p: PartnerBase | null | undefined, contact?: string) {
  if (!p) return [];
  const phone = p.contacts.find((c) => c.name === contact);
  return [
    [p.address.address, p.address.postalCode, p.address.city, p.address.country].filter(Boolean).join(", "),
    [p.vatNumber ? `CUI: ${p.vatNumber}` : "", p.regNumber ? `Reg. Com.: ${p.regNumber}` : ""].filter(Boolean).join(" · "),
    contact ? `Contact: ${contact}${phone?.mobile || phone?.phone ? ` · ${phone.mobile || phone.phone}` : ""}` : undefined,
  ];
}

/** "Comandă de transport" (to the carrier) and "Confirmare comandă" (to the client). */
export function OrderDoc({ kind, number, order, company, partner, terms, logoUrl }: { kind: "carrier" | "client"; number?: string; order: OrderData; company: CompanySettings; partner: PartnerBase | null; terms: string; logoUrl?: string }) {
  const t = kind === "carrier" ? order.carrier : order.client;
  const title = kind === "carrier" ? "Comandă de transport" : "Confirmare comandă";
  const termText = [
    t.paymentTermDays != null ? `${t.paymentTermDays} zile` : "",
    t.paymentMode ? PAYMENT_TERMS_MODE[t.paymentMode].toLowerCase() : "",
    t.payBy ? `prin ${PAY_BY[t.payBy]}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const v = order.vehicle;
  const row = (label: string, value: ReactNode) => (
    <tr>
      <th style={{ width: "26%" }}>{label}</th>
      <td>{value}</td>
    </tr>
  );
  return (
    <div className="a-doc">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, borderBottom: "2px solid #0b1528", paddingBottom: 8, marginBottom: 10 }}>
        <div>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" style={{ maxHeight: 44, marginBottom: 4 }} />
          ) : null}
          <div className="text-[13pt] font-bold">{company.name}</div>
          <div className={small}>{companyLines(company).filter(Boolean).join(" · ")}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="text-[14pt] font-bold uppercase">{title}</div>
          <div className="text-[11pt] font-bold">Nr. {number ?? "—"}</div>
          <div className={small}>Data: {fmtDate(order.date)}</div>
          {order.clientRef ? <div className={small}>Ref. client: {order.clientRef}</div> : null}
        </div>
      </div>

      <table style={{ marginBottom: 8 }}>
        <tbody>
          <tr>
            <Party title={kind === "carrier" ? "Expeditor (comandă emisă de)" : "Prestator"} name={company.name} lines={companyLines(company)} />
            <Party title={kind === "carrier" ? "Transportator" : "Client"} name={partner?.name ?? "—"} lines={partnerLines(partner, t.contactName)} />
          </tr>
        </tbody>
      </table>

      <table style={{ marginBottom: 8 }}>
        <tbody>
          {row("Tip transport", TRANSPORT_TYPES[order.transportType])}
          {row("Rută", `${order.route?.from ?? "—"} → ${order.route?.to ?? "—"}`)}
          {kind === "carrier" ? row("Vehicul", [v.truckType, v.plate ? `Auto: ${v.plate}` : "", v.trailerPlate ? `Remorcă: ${v.trailerPlate}` : "", v.driverName ? `Șofer: ${v.driverName}` : "", v.driverPhone].filter(Boolean).join(" · ") || "—") : null}
        </tbody>
      </table>

      <table style={{ marginBottom: 8 }}>
        <thead>
          <tr>
            <th style={{ width: "13%" }}>Operațiune</th>
            <th style={{ width: "17%" }}>Data / ora</th>
            <th>Locație</th>
            <th style={{ width: "22%" }}>Referință / contact</th>
          </tr>
        </thead>
        <tbody>
          {order.stops.map((s, i) => (
            <tr key={i}>
              <td className="font-bold">{s.kind === "load" ? "Încărcare" : "Descărcare"}</td>
              <td>{stopWhen(s) || "—"}</td>
              <td>
                {s.company ? <b>{s.company}</b> : null}
                {s.company ? <br /> : null}
                {stopAddress(s)}
                {s.notes ? <div className={small}>{s.notes}</div> : null}
              </td>
              <td>
                {s.reference ? <div>Ref: {s.reference}</div> : null}
                {s.contact ? <div>{s.contact}</div> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <table style={{ marginBottom: 8 }}>
        <thead>
          <tr>
            <th>Marfă</th>
          </tr>
        </thead>
        <tbody>
          {order.cargo.length ? (
            order.cargo.map((c, i) => (
              <tr key={i}>
                <td>
                  {cargoLine(c)}
                  {c.reference ? ` · ${c.reference}` : ""}
                  {c.ramp ? " · încărcare cu rampă" : ""}
                  {c.palletExchange ? " · schimb de paleți" : ""}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td>—</td>
            </tr>
          )}
        </tbody>
      </table>

      <table style={{ marginBottom: 8 }}>
        <tbody>
          {row(kind === "carrier" ? "Preț agreat" : "Preț transport", <b>{t.price != null ? `${fmtMoney(t.price, t.currency)} + TVA ${t.vatRate}%` : "—"}</b>)}
          {row("Condiții de plată", termText || "—")}
          {t.priceInfo ? row("Informații preț", t.priceInfo) : null}
          {t.extraInfo ? row("Informații adiționale", t.extraInfo) : null}
          {order.notes ? row("Observații", order.notes) : null}
        </tbody>
      </table>

      <div style={{ whiteSpace: "pre-line", fontSize: "7.5pt", lineHeight: 1.35, textAlign: "justify", marginBottom: 12 }}>
        <div className="mb-1 text-[8pt] font-bold uppercase">Termeni și condiții</div>
        {terms}
      </div>

      <table style={{ breakInside: "avoid" }}>
        <tbody>
          <tr>
            <td style={{ height: "28mm", width: "50%" }}>
              <div className="text-[8pt] font-bold uppercase">{company.name}</div>
              <div className={small}>Semnătură și ștampilă</div>
            </td>
            <td style={{ height: "28mm" }}>
              <div className="text-[8pt] font-bold uppercase">{partner?.name ?? (kind === "carrier" ? "Transportator" : "Client")}</div>
              <div className={small}>Semnătură și ștampilă ({kind === "carrier" ? "confirmare comandă" : "acceptare"})</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
