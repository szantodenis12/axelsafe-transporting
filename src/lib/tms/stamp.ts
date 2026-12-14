/**
 * Company stamp + signature for printed documents. SERVER ONLY.
 * The default image is NEVER committed: it comes from the env var COMPANY_STAMP_PNG_BASE64 (base64 PNG, no "data:" prefix).
 * An image uploaded in Setări › Companie replaces it (served by the admin-only /admin/fisiere route).
 */
import { getCompany } from "./settings";
import type { TmsStore } from "./types";

export async function getStampSrc(store: TmsStore): Promise<string | null> {
  const company = await getCompany(store);
  if (company.stampPath) return `/admin/fisiere?path=${encodeURIComponent(company.stampPath)}`;
  const b64 = process.env.COMPANY_STAMP_PNG_BASE64?.replace(/\s+/g, "");
  return b64 ? `data:image/png;base64,${b64}` : null;
}
