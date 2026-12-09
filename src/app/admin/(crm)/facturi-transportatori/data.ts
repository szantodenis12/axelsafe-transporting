import { routeLabel, type CarrierData, type CarrierInvoiceData, type OrderData } from "@/lib/tms/kinds";
import type { TmsStore } from "@/lib/tms/types";
import type { CarrierFormValues } from "./CarrierInvoiceForm";
import type { CarrierOpt, CarrierOrderOpt } from "./CarrierPicker";
import type { SimpleLine } from "../facturi/fields";

const clean = (s?: string) => s?.replace(/\s*\([A-Z]{2}\)\s*$/, "") ?? "";

export async function loadCarrierContext(store: TmsStore, includeOrderIds: string[] = []) {
  const [carriers, orders] = await Promise.all([store.all<CarrierData>("carrier"), store.all<OrderData>("order")]);
  const carrierOpts: CarrierOpt[] = carriers.map((c) => ({ id: c.id, name: c.data.name })).sort((a, b) => a.name.localeCompare(b.name, "ro"));
  const orderOpts: CarrierOrderOpt[] = orders
    .filter((o) => (includeOrderIds.includes(o.id) || (o.status !== "cancelled" && !(o.data.carrierInvoiceIds ?? []).length)) && (o.data.carrierId ?? o.data.carrier.partnerId) && o.data.transportType !== "road_own_fleet")
    .map((o) => ({ id: o.id, number: o.number ?? o.id.slice(0, 8), carrierId: (o.data.carrierId ?? o.data.carrier.partnerId) as string, currency: o.data.carrier.currency, label: `${o.number ?? o.id.slice(0, 8)} · ${[o.data.route?.from, o.data.route?.to].filter(Boolean).join(" → ") || "—"}` }))
    .sort((a, b) => b.number.localeCompare(a.number, "ro", { numeric: true }));
  return { carrierOpts, orderOpts, carriers, orders };
}

/** Rând „Transport <traseu>” + costurile suplimentare din partea transportatorului. */
export function carrierLines(o: OrderData, orderNumber: string): SimpleLine[] {
  const rl = routeLabel(o.stops ?? []);
  const from = o.route?.from || clean(rl.from) || "—";
  const to = o.route?.to || clean(rl.to) || "—";
  const lines: SimpleLine[] = [{ description: `Transport ${from} → ${to}, comanda ${orderNumber}`, unit: "transport", quantity: 1, price: o.carrier.price ?? 0, vatRate: o.carrier.vatRate ?? 0 }];
  for (const c of o.extraCosts ?? []) if (c.side === "carrier" && c.currency === o.carrier.currency) lines.push({ description: [c.category, c.note].filter(Boolean).join(" – "), unit: "bucată", quantity: 1, price: c.amount, vatRate: c.vatRate ?? o.carrier.vatRate ?? 0 });
  return lines;
}

export const fromRecord = (id: string | undefined, status: string | undefined, d: CarrierInvoiceData): CarrierFormValues => ({
  id,
  status: status ?? "unpaid",
  docType: d.docType,
  invoiceNumber: d.invoiceNumber,
  partnerId: d.partnerId,
  orderIds: d.orderIds,
  paymentMethod: d.paymentMethod,
  payInEur: !!d.payInEur,
  anafIndex: d.anafIndex ?? "",
  issueDate: d.issueDate,
  receivedDate: d.receivedDate,
  dueDays: d.dueDays,
  currency: d.currency,
  exchangeRate: d.exchangeRate ? String(d.exchangeRate).replace(".", ",") : "",
  lines: d.lines.map((l) => ({ description: l.description, unit: l.unit, quantity: l.quantity, price: l.price, vatRate: l.vatRate })),
  discount: d.discount,
  notes: d.notes ?? "",
  locked: d.paid > 0,
});
