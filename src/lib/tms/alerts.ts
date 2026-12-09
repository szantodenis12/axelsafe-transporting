/**
 * Centru de alerte — computed on the fly from the records (no alert table):
 * facturi clienți scadente/depășite, facturi transportatori de plătit, flotă (ITP, RCA …), angajați, parteneri (contracte, asigurare CMR, licență).
 * SERVER ONLY (takes a store).
 */
import { addDays, type CarrierData, type CarrierInvoiceData, type ClientData, type DriverData, type InvoiceData, type VehicleData } from "./kinds";
import type { TmsStore } from "./types";

export type AlertTab = "invoices" | "carrierInvoices" | "fleet" | "drivers" | "carriers" | "clients";
export const ALERT_TABS: Record<AlertTab, string> = {
  invoices: "Facturi clienți",
  carrierInvoices: "Facturi transportatori",
  fleet: "Flotă",
  drivers: "Angajați",
  carriers: "Transportatori",
  clients: "Clienți",
};

export type Alert = {
  tab: AlertTab;
  level: "overdue" | "soon";
  title: string;
  detail?: string;
  /** Data relevantă (scadență / expirare). */
  date: string;
  /** Zile până la dată (negativ = depășit). */
  days: number;
  href: string;
};

const todayIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
const diffDays = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export async function computeAlerts(store: TmsStore, opts: { invoiceSoonDays?: number } = {}): Promise<Alert[]> {
  const today = todayIso();
  const soon = opts.invoiceSoonDays ?? 3;
  const out: Alert[] = [];
  const [invoices, carrierInvoices, vehicles, drivers, carriers, clients] = await Promise.all([
    store.all<InvoiceData>("invoice"),
    store.all<CarrierInvoiceData>("carrier_invoice"),
    store.all<VehicleData>("vehicle"),
    store.all<DriverData>("driver"),
    store.all<CarrierData>("carrier"),
    store.all<ClientData>("client"),
  ]);

  for (const inv of invoices) {
    const d = inv.data;
    if (inv.status === "paid" || inv.status === "cancelled" || d.docType === "proforma" || !d.dueDate) continue;
    const days = diffDays(today, d.dueDate);
    if (days > soon) continue;
    out.push({
      tab: "invoices",
      level: days < 0 ? "overdue" : "soon",
      title: `${inv.number ?? "Factură"} · ${d.partnerName ?? ""}`.trim(),
      detail: `${(d.totals.total - (d.paid ?? 0)).toFixed(2)} ${d.currency} de încasat`,
      date: d.dueDate,
      days,
      href: `/admin/facturi/${inv.id}`,
    });
  }

  for (const inv of carrierInvoices) {
    const d = inv.data;
    if (inv.status === "paid" || !d.dueDate) continue;
    const days = diffDays(today, d.dueDate);
    if (days > soon) continue;
    out.push({
      tab: "carrierInvoices",
      level: days < 0 ? "overdue" : "soon",
      title: `${d.invoiceNumber} · ${d.partnerName ?? ""}`,
      detail: `${(d.totals.total - (d.paid ?? 0)).toFixed(2)} ${d.currency} de plătit`,
      date: d.dueDate,
      days,
      href: `/admin/facturi-transportatori/${inv.id}`,
    });
  }

  const dated = (tab: AlertTab, label: string, href: string, alerts: VehicleData["alerts"] | undefined) => {
    for (const a of alerts ?? []) {
      if (a.done || !a.expiry) continue;
      const days = diffDays(today, a.expiry);
      if (days > (a.daysBefore ?? 20)) continue;
      out.push({ tab, level: days < 0 ? "overdue" : "soon", title: `${a.type} · ${label}`, detail: a.notes, date: a.expiry, days, href });
    }
  };
  for (const v of vehicles) if (v.data.status !== "sold") dated("fleet", v.data.plate, `/admin/flota/${v.id}`, v.data.alerts);
  for (const p of drivers) if (p.data.active) {
    dated("drivers", p.data.name, `/admin/angajati/${p.id}`, p.data.alerts);
    if (p.data.licence?.expiry) dated("drivers", p.data.name, `/admin/angajati/${p.id}`, [{ id: "licence", type: "Permis de conducere", expiry: p.data.licence.expiry, daysBefore: 30 }]);
  }

  const partnerDates = (tab: AlertTab, name: string, href: string, items: [string, string | undefined][]) => {
    for (const [type, expiry] of items) {
      if (!expiry) continue;
      const days = diffDays(today, expiry);
      if (days > 30) continue;
      out.push({ tab, level: days < 0 ? "overdue" : "soon", title: `${type} · ${name}`, date: expiry, days, href });
    }
  };
  for (const c of carriers) {
    if (c.data.blocked || c.data.isOwnCompany) continue;
    partnerDates("carriers", c.data.name, `/admin/transportatori/${c.id}`, [
      ["Asigurare CMR", c.data.cmrInsurance?.expiry],
      ["Licență transport", c.data.licenceExpiry],
      ["Contract", c.data.contractExpiry],
    ]);
  }
  for (const c of clients) {
    if (c.data.blocked) continue;
    partnerDates("clients", c.data.name, `/admin/clienti/${c.id}`, [["Contract", c.data.contractExpiry]]);
  }

  return out.sort((a, b) => a.days - b.days);
}

export { addDays };
