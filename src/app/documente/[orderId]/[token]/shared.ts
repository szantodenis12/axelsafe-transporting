import type { OrderDocType } from "@/lib/tms/kinds";

/** Document types a carrier may upload, with RO + EN labels. Safe for client and server. */
export const CARRIER_DOC_TYPES: { value: OrderDocType; ro: string; en: string }[] = [
  { value: "carrier_confirmation", ro: "Comandă confirmată (semnată și ștampilată)", en: "Confirmed order (signed and stamped)" },
  { value: "cmr", ro: "CMR", en: "CMR" },
  { value: "carrier_invoice", ro: "Factura transportatorului", en: "Carrier invoice" },
  { value: "pod", ro: "POD / aviz", en: "POD / delivery note" },
  { value: "other", ro: "Alte documente", en: "Other documents" },
];

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 4.4 * 1024 * 1024;
export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.heic,application/pdf,image/jpeg,image/png,image/webp,image/heic";

export type UploadState = { status: "idle" } | { status: "ok"; received: { name: string; label: string }[] } | { status: "demo" } | { status: "error"; message: string };

export type PositionState = { status: "ok"; at: string } | { status: "demo" } | { status: "error"; message: string };
/** Minimum gap between two accepted positions of the same order from the same device (the server enforces it). */
export const POSITION_MIN_GAP_MS = 2 * 60_000;
/** Automatic sending interval while the page is open. */
export const POSITION_AUTO_MS = 10 * 60_000;
