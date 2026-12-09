import type { ReactNode } from "react";
import { fmtDate } from "@/lib/tms/format";
import type { CmrData } from "@/lib/tms/kinds";

function Box({ n, ro, en, children, span = 1, rows = 1, h }: { n: number; ro: string; en: string; children?: ReactNode; span?: number; rows?: number; h?: string }) {
  return (
    <td colSpan={span} rowSpan={rows} style={{ height: h, padding: "3px 5px" }}>
      <div style={{ fontSize: "6.5pt", lineHeight: 1.15, opacity: 0.75 }}>
        <b>{n}</b> {ro} / {en}
      </div>
      <div style={{ fontSize: "9pt", whiteSpace: "pre-line" }}>{children}</div>
    </td>
  );
}

const party = (p: { name: string; address?: string; country?: string }) => [p.name, p.address, p.country].filter(Boolean).join("\n");

/** CMR consignment note laid out like the 24-box form (RO / EN labels). */
export function CmrSheet({ cmr, number }: { cmr: CmrData; number?: string }) {
  const goods = cmr.goods.length ? cmr.goods : [{}];
  const totalKg = cmr.goods.reduce((s, g) => s + (g.grossKg ?? 0), 0);
  const totalVol = cmr.goods.reduce((s, g) => s + (g.volumeM3 ?? 0), 0);
  return (
    <div className="a-doc" style={{ fontSize: "9pt" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <div style={{ fontSize: "14pt", fontWeight: 700 }}>SCRISOARE DE TRANSPORT CMR</div>
        <div style={{ fontSize: "10pt", fontWeight: 700 }}>CMR / INTERNATIONAL CONSIGNMENT NOTE · Nr. {number ?? "—"}</div>
      </div>
      <table style={{ tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
          <col style={{ width: "10%" }} />
        </colgroup>
        <tbody>
          <tr>
            <Box n={1} ro="Expeditor (nume, adresă, țară)" en="Sender (name, address, country)" span={5} h="22mm">{party(cmr.sender)}</Box>
            <Box n={16} ro="Transportator (nume, adresă, țară)" en="Carrier (name, address, country)" span={5} rows={2}>
              {[cmr.carrierName, cmr.carrierAddress, cmr.plate ? `Nr. auto / Vehicle: ${cmr.plate}` : "", cmr.driverName ? `Șofer / Driver: ${cmr.driverName}` : ""].filter(Boolean).join("\n")}
            </Box>
          </tr>
          <tr>
            <Box n={2} ro="Destinatar (nume, adresă, țară)" en="Consignee (name, address, country)" span={5} h="22mm">{party(cmr.consignee)}</Box>
          </tr>
          <tr>
            <Box n={3} ro="Locul de livrare a mărfii" en="Place of delivery of the goods" span={5} h="16mm">{[cmr.delivery.place, cmr.delivery.country].filter(Boolean).join(", ")}</Box>
            <Box n={17} ro="Transportatori succesivi" en="Successive carriers" span={5} />
          </tr>
          <tr>
            <Box n={4} ro="Locul și data încărcării" en="Place and date of taking over the goods" span={5} h="16mm">
              {[cmr.pickup.place, cmr.pickup.date ? fmtDate(cmr.pickup.date) : ""].filter(Boolean).join(" · ")}
            </Box>
            <Box n={18} ro="Rezerve și observații ale transportatorului" en="Carrier's reservations and observations" span={5}>{cmr.otherParticulars}</Box>
          </tr>
          <tr>
            <Box n={5} ro="Documente anexate" en="Documents attached" span={10} h="12mm">{cmr.documentsHanded}</Box>
          </tr>
          <tr>
            <Box n={6} ro="Semne și numere" en="Marks and Nos" span={1} />
            <Box n={7} ro="Nr. de colete" en="Number of packages" span={1} />
            <Box n={8} ro="Mod ambalare" en="Method of packing" span={2} />
            <Box n={9} ro="Natura mărfii" en="Nature of the goods" span={3} />
            <Box n={10} ro="Nr. statistic" en="Statistical no." span={1} />
            <Box n={11} ro="Greutate brută kg" en="Gross weight kg" span={1} />
            <Box n={12} ro="Volum m³" en="Volume m³" span={1} />
          </tr>
          {goods.map((g, i) => (
            <tr key={i}>
              <td style={{ height: "9mm" }}>{i + 1}</td>
              <td>{g.packages ?? ""}</td>
              <td colSpan={2}>{g.packaging ?? ""}</td>
              <td colSpan={3}>{g.nature ?? ""}</td>
              <td />
              <td>{g.grossKg ?? ""}</td>
              <td>{g.volumeM3 ?? ""}</td>
            </tr>
          ))}
          <tr>
            <td colSpan={8} style={{ textAlign: "right", fontSize: "8pt" }}>Total</td>
            <td>{totalKg || ""}</td>
            <td>{totalVol || ""}</td>
          </tr>
          <tr>
            <Box n={13} ro="Instrucțiunile expeditorului" en="Sender's instructions" span={5} h="20mm">{cmr.senderInstructions}</Box>
            <Box n={14} ro="Prescripții de plată (franco / ne-franco)" en="Instructions as to payment for carriage" span={3} />
            <Box n={15} ro="Rambursare" en="Cash on delivery" span={2}>{cmr.cashOnDelivery}</Box>
          </tr>
          <tr>
            <Box n={19} ro="Convenții speciale" en="Special agreements" span={5} h="16mm">{cmr.specialAgreements}</Box>
            <Box n={20} ro="De plată de către" en="To be paid by" span={5} />
          </tr>
          <tr>
            <Box n={21} ro="Încheiat la / data" en="Established in / on" span={10}>
              {[cmr.issuedIn, cmr.issuedOn ? fmtDate(cmr.issuedOn) : ""].filter(Boolean).join(" · ")}
            </Box>
          </tr>
          <tr>
            <Box n={22} ro="Semnătura și ștampila expeditorului" en="Signature and stamp of the sender" span={3} h="28mm" />
            <Box n={23} ro="Semnătura și ștampila transportatorului" en="Signature and stamp of the carrier" span={3} />
            <Box n={24} ro="Recepția mărfii (loc, dată, semnătură)" en="Goods received (place, date, signature)" span={4} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
