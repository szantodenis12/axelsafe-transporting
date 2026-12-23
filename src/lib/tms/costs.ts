/**
 * Cost per km per vehicle (EUR). Costs = expense records + vendor invoices (net) with a vehicleId;
 * km = route.km of the orders driven with the vehicle in the period; revenue = client price of those orders.
 * SERVER ONLY (BNR rates through fx.ts); the maths itself is pure and takes a converter.
 */
import { bnrFullHistory, type FxDay } from "./fx";
import { isDrivenOrder, orderOnVehicle, tripDate } from "./fleet";
import { round2, type ExpenseData, type OrderData, type VehicleData, type VendorInvoiceData } from "./kinds";
import type { TmsRecord } from "./types";

/** amount in `currency` on `date` → EUR; `rate` = RON per unit stored on the document (preferred). Null when no rate is known. */
export type EurConverter = (amount: number, currency: string, date: string, rate?: number) => number | null;

/** Builds a converter from BNR history (newest first): the rate of the document date when published, else the latest. */
export function converterFromDays(days: FxDay[]): EurConverter {
  const dayFor = (date: string) => days.find((d) => d.date <= date) ?? days[0];
  return (amount, currency, date, rate) => {
    if (currency === "EUR") return round2(amount);
    const day = dayFor(date);
    const eur = day?.rates.EUR;
    if (!eur) return null;
    const perUnit = currency === "RON" ? 1 : rate && rate > 0 ? rate : day.rates[currency];
    return perUnit ? round2((amount * perUnit) / eur) : null;
  };
}

/** Converter over already loaded latest rates (RON per 1 unit), e.g. the reports' `Rates`. */
export function converterFromRates(rates: Partial<Record<string, number>>): EurConverter {
  return (amount, currency, _date, rate) => {
    if (currency === "EUR") return round2(amount);
    const eur = rates.EUR;
    const perUnit = currency === "RON" ? 1 : rate && rate > 0 ? rate : rates[currency];
    return eur && perUnit ? round2((amount * perUnit) / eur) : null;
  };
}

/** One BNR fetch per request (bnrHistory is cached in memory for an hour). */
export async function loadEurConverter(): Promise<EurConverter> {
  return converterFromDays(await bnrFullHistory());
}

export type CostCategory = { category: string; eur: number };
export type VehicleCostRow = {
  vehicleId: string;
  plate: string;
  make: string;
  km: number;
  trips: number;
  /** Total costs in EUR; null when no document could be converted. */
  costEur: number | null;
  /** Documents left out of the total because no rate was available. */
  missingRate: number;
  docs: number;
  byCategory: CostCategory[];
  costPerKm: number | null;
  revenueEur: number | null;
  revenuePerKm: number | null;
  marginPerKm: number | null;
};

type Rec<T> = TmsRecord<T>;

export function vehicleCosts(input: {
  vehicles: Rec<VehicleData>[];
  orders: Rec<OrderData>[];
  expenses: Rec<ExpenseData>[];
  invoices: Rec<VendorInvoiceData>[];
  from: string;
  to: string;
  toEur: EurConverter;
  /** Restrict to one vehicle. */
  vehicleId?: string;
}): VehicleCostRow[] {
  const { from, to, toEur } = input;
  const inRange = (d: string) => d >= from && d <= to;
  const vehicles = input.vehicleId ? input.vehicles.filter((v) => v.id === input.vehicleId) : input.vehicles;
  const rows = new Map<string, VehicleCostRow & { cats: Map<string, number>; converted: number; revMissing: boolean }>();
  const row = (v: Rec<VehicleData>) => {
    let r = rows.get(v.id);
    if (!r) {
      r = { vehicleId: v.id, plate: v.data.plate, make: v.data.make, km: 0, trips: 0, costEur: null, missingRate: 0, docs: 0, byCategory: [], costPerKm: null, revenueEur: null, revenuePerKm: null, marginPerKm: null, cats: new Map(), converted: 0, revMissing: false };
      rows.set(v.id, r);
    }
    return r;
  };
  const known = new Set(vehicles.map((v) => v.id));
  const addCost = (vehicleId: string | undefined, category: string, amount: number, currency: string, date: string, rate?: number) => {
    const v = vehicleId && known.has(vehicleId) ? vehicles.find((x) => x.id === vehicleId) : undefined;
    if (!v) return;
    const r = row(v);
    r.docs += 1;
    const eur = toEur(amount, currency, date, rate);
    if (eur == null) {
      r.missingRate += 1;
      return;
    }
    r.converted += 1;
    r.cats.set(category, round2((r.cats.get(category) ?? 0) + eur));
    r.costEur = round2((r.costEur ?? 0) + eur);
  };
  for (const e of input.expenses) if (inRange(e.data.date)) addCost(e.data.vehicleId, e.data.category || "Altele", e.data.amount, e.data.currency, e.data.date, e.data.exchangeRate);
  for (const i of input.invoices) if (inRange(i.data.issueDate)) addCost(i.data.vehicleId, i.data.category || "Altele", i.data.totals?.net ?? 0, i.data.currency, i.data.issueDate, i.data.exchangeRate);

  for (const o of input.orders) {
    const km = o.data.route?.km;
    if (!isDrivenOrder(o) || !km || km <= 0) continue;
    const date = tripDate(o.data);
    if (!inRange(date)) continue;
    const v = vehicles.find((x) => orderOnVehicle(o.data, x.id, x.data.plate));
    if (!v) continue;
    const r = row(v);
    r.km += km;
    r.trips += 1;
    const extras = (o.data.extraCosts ?? []).filter((c) => c.side === "client");
    const parts = [{ amount: o.data.client.price ?? 0, currency: o.data.client.currency }, ...extras.map((c) => ({ amount: c.amount, currency: c.currency }))];
    for (const p of parts) {
      const eur = p.amount ? toEur(p.amount, p.currency, date) : 0;
      if (eur == null) r.revMissing = true;
      else r.revenueEur = round2((r.revenueEur ?? 0) + eur);
    }
  }

  const out: VehicleCostRow[] = [];
  for (const r of rows.values()) {
    const { cats, converted, revMissing, ...pub } = r;
    void converted;
    void revMissing;
    const costPerKm = r.km > 0 && r.costEur != null ? r.costEur / r.km : null;
    const revenuePerKm = r.km > 0 && r.revenueEur != null && !r.revMissing ? r.revenueEur / r.km : null;
    out.push({
      ...pub,
      byCategory: [...cats.entries()].map(([category, eur]) => ({ category, eur })).sort((a, b) => b.eur - a.eur),
      costPerKm,
      revenuePerKm,
      marginPerKm: costPerKm != null && revenuePerKm != null ? revenuePerKm - costPerKm : null,
    });
  }
  // Highest cost per km first; vehicles without km (or without a rate) last, by total cost.
  return out.sort((a, b) => (b.costPerKm ?? -1) - (a.costPerKm ?? -1) || (b.costEur ?? 0) - (a.costEur ?? 0) || a.plate.localeCompare(b.plate));
}
