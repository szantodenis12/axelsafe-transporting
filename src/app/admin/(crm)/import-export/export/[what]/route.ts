import type { NextRequest } from "next/server";
import { INVOICE_STATUS, ORDER_STATUS, PAYMENT_METHODS, TRANSPORT_TYPES, routeLabel, type CarrierData, type CarrierInvoiceData, type ClientData, type InvoiceData, type OrderData, type PartnerBase, type PaymentMethod, type VendorInvoiceData } from "@/lib/tms/kinds";
import { fmtDate } from "@/lib/tms/format";
import { tms } from "@/lib/tms/store";
import { csvResponse, loadDocs, nameMap, parseParams, toCsv, type SP } from "../../../rapoarte/_lib/core";

type Row = (string | number | null)[];

function partnerRows(rows: { number?: string; status?: string; data: PartnerBase }[]): Row[] {
  const head: Row = ["Denumire", "CUI", "Nr. Reg. Com.", "Adresa", "Localitate", "Județ", "Țara", "Telefon", "Email", "Monedă", "Zile scadență", "Blocat"];
  return [
    head,
    ...rows.map((r): Row => {
      const c = r.data.contacts?.[0];
      return [r.data.name, r.data.vatNumber ?? "", r.data.regNumber ?? "", r.data.address?.address ?? "", r.data.address?.city ?? "", r.data.address?.county ?? "", r.data.address?.country ?? "", c?.mobile || c?.phone || "", c?.email || "", r.data.currency ?? "", r.data.paymentTermDays ?? "", r.data.blocked ? "da" : "nu"];
    }),
  ];
}

/** GET /admin/import-export/export/<clienti|transportatori|comenzi|facturi|incasari>[?from&to] → CSV (BOM, `;`). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  const { store } = await tms();
  const sp: SP = {};
  for (const [k, v] of request.nextUrl.searchParams.entries()) sp[k] = v;
  const p = parseParams(sp);
  const range = `${p.from}_${p.to}`;

  if (what === "clienti") return csvResponse("clienti.csv", toCsv(partnerRows(await store.all<ClientData>("client"))));
  if (what === "transportatori") return csvResponse("transportatori.csv", toCsv(partnerRows(await store.all<CarrierData>("carrier"))));

  if (what === "comenzi") {
    const [orders, clients, carriers] = await Promise.all([store.all<OrderData>("order"), store.all<ClientData>("client"), store.all<CarrierData>("carrier")]);
    const cn = nameMap(clients);
    const rn = nameMap(carriers);
    const rows: Row[] = [["Nr.", "Data", "Tip transport", "Client", "Transportator", "Rută", "Venit (fără TVA)", "Monedă venit", "Cost (fără TVA)", "Monedă cost", "Dispecer", "Status"]];
    for (const o of orders.filter((x) => x.data.date >= p.from && x.data.date <= p.to).sort((a, b) => a.data.date.localeCompare(b.data.date))) {
      const r = o.data.stops?.length ? routeLabel(o.data.stops) : { from: o.data.route?.from ?? "", to: o.data.route?.to ?? "" };
      rows.push([o.number ?? "", o.data.date, TRANSPORT_TYPES[o.data.transportType] ?? o.data.transportType, cn.get(o.data.clientId ?? o.data.client.partnerId ?? "") ?? "", rn.get(o.data.carrierId ?? o.data.carrier.partnerId ?? "") ?? "", `${r.from} → ${r.to}`, o.data.client.price ?? "", o.data.client.currency, o.data.carrier.price ?? "", o.data.carrier.currency, o.data.forwarderName ?? "", ORDER_STATUS[o.status as keyof typeof ORDER_STATUS] ?? o.status ?? ""]);
    }
    return csvResponse(`comenzi_${range}.csv`, toCsv(rows));
  }

  if (what === "facturi") {
    const [inv, car, ven] = await Promise.all([store.all<InvoiceData>("invoice"), store.all<CarrierInvoiceData>("carrier_invoice"), store.all<VendorInvoiceData>("vendor_invoice")]);
    const rows: Row[] = [["Tip", "Serie/Nr.", "Partener", "Data", "Scadență", "Monedă", "Fără TVA", "TVA", "Total", "Încasat / plătit", "Rest", "Status"]];
    const inRange = (d: string) => d >= p.from && d <= p.to;
    for (const r of inv) if (inRange(r.data.issueDate)) rows.push(["Emisă", r.number ?? "", r.data.partnerName ?? "", r.data.issueDate, r.data.dueDate, r.data.currency, r.data.totals.net, r.data.totals.vat, r.data.totals.total, r.data.paid ?? 0, Math.round((r.data.totals.total - (r.data.paid ?? 0)) * 100) / 100, INVOICE_STATUS[r.status as keyof typeof INVOICE_STATUS] ?? r.status ?? ""]);
    for (const r of car) if (inRange(r.data.issueDate)) rows.push(["Transportator", r.data.invoiceNumber, r.data.partnerName ?? "", r.data.issueDate, r.data.dueDate, r.data.currency, r.data.totals.net, r.data.totals.vat, r.data.totals.total, r.data.paid ?? 0, Math.round((r.data.totals.total - (r.data.paid ?? 0)) * 100) / 100, r.status ?? ""]);
    for (const r of ven) if (inRange(r.data.issueDate)) rows.push(["Furnizor", r.data.invoiceNumber, r.data.partnerName ?? "", r.data.issueDate, r.data.dueDate, r.data.currency, r.data.totals.net, r.data.totals.vat, r.data.totals.total, r.data.paid ?? 0, Math.round((r.data.totals.total - (r.data.paid ?? 0)) * 100) / 100, r.status ?? ""]);
    return csvResponse(`facturi_${range}.csv`, toCsv(rows));
  }

  if (what === "incasari") {
    const set = await loadDocs(store);
    const rows: Row[] = [["Data", "Sens", "Partener", "Factura", "Metodă", "Chitanță", "Monedă", "Sumă", "Notă"]];
    for (const x of set.payments.filter((y) => y.date >= p.from && y.date <= p.to).sort((a, b) => a.date.localeCompare(b.date))) {
      rows.push([fmtDate(x.date), x.direction === "in" ? "Încasare" : "Plată", x.partnerName, x.docNumber, PAYMENT_METHODS[x.method as PaymentMethod] ?? x.method, x.receipt ?? "", x.currency, x.amount, x.note ?? ""]);
    }
    return csvResponse(`incasari-plati_${range}.csv`, toCsv(rows));
  }

  return new Response("Export necunoscut", { status: 404 });
}
