/** Isomorphic helpers shared by the order / quote / CMR forms (no server imports). */
import type { Cargo, Currency, LocationData, PartnerBase, PartyTerms, PaymentTermsMode, Stop } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";

export const blankCargo = (): Cargo => ({ load: "FTL", type: "Generală", ramp: false, palletExchange: false });
export const blankStop = (kind: Stop["kind"]): Stop => ({ kind, address: "", city: "", country: "RO" });
export const blankTerms = (): PartyTerms => ({ rateMode: "standard", currency: "EUR", vatRate: 21, paymentTermDays: 30 });

export type PartnerOption = {
  id: string;
  name: string;
  blocked: boolean;
  blockedReason?: string;
  own: boolean;
  contacts: { name: string; phone?: string }[];
  paymentTermDays?: number;
  vatRate?: number;
  currency?: Currency;
  paymentMode?: PaymentTermsMode;
};
export type VehicleOption = { id: string; plate: string; type?: string; ownerId?: string };
export type LocationOption = { id: string; label: string; data: LocationData };
export type RouteOption = { id: string; label: string; distanceKm?: number };
export type CustomsOption = { id: string; label: string };
export type SeriesOption = { name: string; label: string; transportType?: string; number: string };

export function toPartnerOption(r: TmsRecord<PartnerBase & { isOwnCompany?: boolean }>): PartnerOption {
  const d = r.data;
  return {
    id: r.id,
    name: d.name,
    blocked: !!d.blocked,
    blockedReason: d.blockedReason,
    own: !!d.isOwnCompany,
    contacts: (d.contacts ?? []).filter((c) => c.name).map((c) => ({ name: c.name as string, phone: c.mobile || c.phone })),
    paymentTermDays: d.paymentTermDays,
    vatRate: d.vatRate,
    currency: d.currency,
    paymentMode: d.paymentMode,
  };
}

/** What the order / quote form needs from the store. */
export type FormOptions = {
  clients: PartnerOption[];
  carriers: PartnerOption[];
  vehicles: VehicleOption[];
  locations: LocationOption[];
  customs: CustomsOption[];
  routes?: RouteOption[];
  series: SeriesOption[];
  cargoTypes: string[];
  packaging: string[];
};

export const numStr = (n: number | undefined | null) => (n == null ? "" : String(n));
