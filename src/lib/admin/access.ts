/**
 * Role-based access to the admin area — pure (no server APIs), shared by the proxy header check,
 * requireAdmin(), route handlers and the client shell navigation.
 *   admin / dispatcher: everything.
 *   accounting: only the financial area below.
 */
import type { UserRole } from "@/lib/leads/schema";

const ACCOUNTING_REPORTS = ["facturi-emise", "facturi-intarziate", "de-incasat", "de-platit", "incasari", "cash-flow", "cheltuieli", "solduri"] as const;

const ACCOUNTING_PREFIXES: readonly string[] = [
  "/admin/facturi", // also covers nothing else: matched on segment boundary, siblings listed separately
  "/admin/facturi-transportatori",
  "/admin/facturi-furnizori",
  "/admin/incasari",
  "/admin/e-factura",
  "/admin/curs-valutar",
  "/admin/verificare",
  "/admin/fisiere",
  "/admin/cautare",
  "/admin/login",
  "/admin/rapoarte", // hub page only (exact match, see below)
];

const normalize = (p: string) => {
  const path = p.split("?")[0].split("#")[0];
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
};

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function canAccess(role: UserRole, pathname: string): boolean {
  if (role !== "accounting") return true;
  const path = normalize(pathname);
  if (path === "/admin/rapoarte") return true;
  const rep = ACCOUNTING_REPORTS.find((r) => under(path, `/admin/rapoarte/${r}`));
  if (rep) {
    const rest = path.slice(`/admin/rapoarte/${rep}`.length);
    return rest === "" || rest === "/export";
  }
  return ACCOUNTING_PREFIXES.filter((p) => p !== "/admin/rapoarte").some((p) => under(path, p));
}

/** Where a role lands after login / when it hits a page it may not see. */
export function homeFor(role: UserRole): string {
  return role === "accounting" ? "/admin/facturi" : "/admin";
}

/** Report keys visible to a role (null = all). */
export function allowedReportKeys(role: UserRole): readonly string[] | null {
  return role === "accounting" ? ACCOUNTING_REPORTS : null;
}
