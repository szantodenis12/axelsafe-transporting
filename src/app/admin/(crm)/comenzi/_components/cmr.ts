/** Builds a CMR document from an order (print + "CMR nou din comandă"). Isomorphic. */
import type { CmrData, OrderData, PartnerBase, Stop } from "@/lib/tms/kinds";

const addr = (s: Stop) => [s.address, [s.postalCode, s.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");

export function cmrFromOrder(o: OrderData, carrier?: PartnerBase | null, issuedOn?: string): CmrData {
  const first = o.stops.find((s) => s.kind === "load");
  const last = [...o.stops].reverse().find((s) => s.kind === "unload");
  const carrierAddr = carrier ? [carrier.address.address, carrier.address.city, carrier.address.country].filter(Boolean).join(", ") : undefined;
  return {
    orderId: undefined,
    sender: { name: first?.company ?? "", address: first ? addr(first) : "", country: first?.country },
    consignee: { name: last?.company ?? "", address: last ? addr(last) : "", country: last?.country },
    pickup: { place: first ? [first.city, first.country].filter(Boolean).join(", ") : undefined, country: first?.country, date: first?.date },
    delivery: { place: last ? [last.city, last.country].filter(Boolean).join(", ") : undefined, country: last?.country },
    carrierName: carrier?.name,
    carrierAddress: carrierAddr,
    plate: [o.vehicle.plate, o.vehicle.trailerPlate].filter(Boolean).join(" / ") || undefined,
    driverName: o.vehicle.driverName,
    goods: o.cargo.map((c) => ({ packages: c.quantity, packaging: c.packaging, nature: c.description || c.type, grossKg: c.weightKg, volumeM3: c.volumeM3 })),
    issuedIn: first?.city,
    issuedOn,
  };
}
