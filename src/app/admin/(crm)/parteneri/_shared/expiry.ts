import { daysUntil } from "@/lib/tms/format";
import type { CarrierData } from "@/lib/tms/kinds";

/** Worst state of the CMR insurance / transport licence: expired, or expiring within 30 days. */
export function expiryState(d: Pick<CarrierData, "cmrInsurance" | "licenceExpiry">): "expired" | "soon" | null {
  const days = [daysUntil(d.cmrInsurance?.expiry), daysUntil(d.licenceExpiry)].filter((n): n is number => n !== null);
  if (!days.length) return null;
  const m = Math.min(...days);
  return m < 0 ? "expired" : m <= 30 ? "soon" : null;
}
