import type { NextRequest } from "next/server";
import { fmtDate } from "@/lib/tms/format";
import { round2, vatOf, type ClientData, type InvoiceData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { parseParams, type SP } from "../../rapoarte/_lib/core";

const esc = (v: string | number | undefined | null) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const n2 = (n: number) => (Math.round(n * 100) / 100).toFixed(2);
const n4 = (n: number) => (Math.round(n * 10000) / 10000).toFixed(4);
const tag = (name: string, value: string | number | undefined | null, pad = "      ") => `${pad}<${name}>${esc(value)}</${name}>`;

/**
 * GET /admin/import-export/saga?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Issued invoices (not proforma, not cancelled) as a Saga-style XML. Structure to be checked with the accountant.
 */
export async function GET(request: NextRequest) {
  const { store } = await tms();
  const sp: SP = {};
  for (const [k, v] of request.nextUrl.searchParams.entries()) sp[k] = v;
  const p = parseParams(sp);
  const [company, clients, invoices] = await Promise.all([getCompany(store), store.all<ClientData>("client"), store.all<InvoiceData>("invoice")]);
  const cif = new Map(clients.map((c) => [c.id, c.data.vatNumber ?? ""]));
  const list = invoices
    .filter((r) => r.status !== "cancelled" && r.data.docType !== "proforma" && r.data.issueDate >= p.from && r.data.issueDate <= p.to)
    .sort((a, b) => a.data.issueDate.localeCompare(b.data.issueDate) || (a.number ?? "").localeCompare(b.number ?? "", "ro", { numeric: true }));

  const out: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', `<!-- Export AXEL SAFE ${p.from} - ${p.to}: structura de verificat cu contabilul -->`, "<Facturi>"];
  for (const r of list) {
    const d = r.data;
    const grossNet = d.lines.reduce((s, l) => s + round2(l.quantity * l.price), 0);
    const ratio = grossNet > 0 ? d.totals.net / grossNet : 1; // spreads a document discount over the lines
    out.push("  <Factura>", "    <Antet>");
    out.push(
      tag("FurnizorNume", company.name),
      tag("FurnizorCIF", company.vatNumber),
      tag("ClientNume", d.partnerName),
      tag("ClientCIF", cif.get(d.partnerId) ?? ""),
      tag("FacturaNumar", r.number),
      tag("FacturaData", fmtDate(d.issueDate)),
      tag("FacturaScadenta", fmtDate(d.dueDate)),
      tag("FacturaMoneda", d.currency),
      tag("FacturaCurs", d.exchangeRate ? n4(d.exchangeRate) : ""),
      tag("FacturaTVA", n2(d.totals.vat)),
      tag("FacturaTotal", n2(d.totals.total)),
    );
    out.push("    </Antet>", "    <Detalii>", "      <Continut>");
    d.lines.forEach((l, i) => {
      const price = l.price * ratio;
      const value = round2(l.quantity * price);
      const rate = vatOf(l.vatKey).rate;
      out.push(
        "        <Linie>",
        tag("LinieNrCrt", i + 1, "          "),
        tag("Descriere", [l.service, l.description].filter(Boolean).join(" - "), "          "),
        tag("UM", l.unit, "          "),
        tag("Cantitate", n2(l.quantity), "          "),
        tag("Pret", n4(price), "          "),
        tag("Valoare", n2(value), "          "),
        tag("CotaTVA", rate, "          "),
        tag("TVA", n2(round2((value * rate) / 100)), "          "),
        "        </Linie>",
      );
    });
    out.push("      </Continut>", "    </Detalii>", "  </Factura>");
  }
  out.push("</Facturi>");
  return new Response(`${out.join("\n")}\n`, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="facturi-saga_${p.from}_${p.to}.xml"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
