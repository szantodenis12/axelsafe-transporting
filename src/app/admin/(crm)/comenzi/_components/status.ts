import type { OrderData } from "@/lib/tms/kinds";

/** Status change -> effective dates for reports (only stamped once). */
export function stampsFor(status: string, current?: Pick<OrderData, "loadedAt" | "unloadedAt" | "doneAt">): Partial<OrderData> {
  const now = new Date().toISOString();
  if (status === "loaded" && !current?.loadedAt) return { loadedAt: now };
  if (status === "unloaded" && !current?.unloadedAt) return { unloadedAt: now };
  if (status === "done" && !current?.doneAt) return { doneAt: now };
  return {};
}

export const KEY_DOCS = ["client_confirmation", "carrier_confirmation", "cmr", "carrier_invoice"] as const;
export const missingDocs = (o: Pick<OrderData, "files" | "transportType">) => {
  const have = new Set((o.files ?? []).map((f) => f.docType));
  return KEY_DOCS.filter((k) => !have.has(k) && !(o.transportType === "road_own_fleet" && (k === "carrier_confirmation" || k === "carrier_invoice")));
};
