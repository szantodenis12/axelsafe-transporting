/**
 * Finalized-record lock — isomorphic (used by pages AND server actions).
 *
 *   order            status "done" (Finalizată)
 *   invoice          status "paid", or e-Factura "sent" / "confirmed"
 *   carrier_invoice  status "paid"
 *   vendor_invoice   status "paid"
 *
 * Locked records may be modified only by the owner account ("cont principal", CurrentUser.isOwner).
 * Setting a status TO done/paid is allowed for anyone who could edit before (the record is not locked yet);
 * every change on an already-locked record (including moving the status away) is owner-only.
 */
import type { TmsKind } from "./types";

export const LOCK_ERROR = "Înregistrarea este finalizată și blocată. Doar contul principal o poate modifica.";
export const LOCK_NOTICE_TITLE = "Finalizată — blocată pentru modificări";
export const LOCK_NOTICE_TEXT = "Doar contul principal poate modifica.";
export const LOCK_OWNER_NOTICE = "Editezi o înregistrare finalizată (ești cont principal). Modificările rămân în istoric.";

type Lockable = { status?: string | null; data?: unknown };

/** Why the record is locked (Romanian, short) — or null when it is not locked. */
export function lockReason(kind: TmsKind | string, rec: Lockable | null | undefined): string | null {
  if (!rec) return null;
  const data = (rec.data ?? {}) as { efactura?: string };
  switch (kind) {
    case "order":
      return rec.status === "done" ? "Comandă finalizată" : null;
    case "invoice":
      if (rec.status === "paid") return "Factură plătită";
      if (data.efactura === "sent" || data.efactura === "confirmed") return "Factură trimisă în e-Factura";
      return null;
    case "carrier_invoice":
    case "vendor_invoice":
      return rec.status === "paid" ? "Factură plătită" : null;
    default:
      return null;
  }
}

export const isLocked = (kind: TmsKind | string, rec: Lockable | null | undefined): boolean => lockReason(kind, rec) !== null;

/** True when `user` may modify `rec` (not locked, or the user is the owner). */
export const canModify = (user: { isOwner: boolean }, kind: TmsKind | string, rec: Lockable | null | undefined): boolean => user.isOwner || !isLocked(kind, rec);

/** Server actions: throws (→ `guard()` turns it into an error ActionState) when a non-owner touches a locked record. */
export function assertUnlocked(user: { isOwner: boolean }, kind: TmsKind | string, rec: Lockable | null | undefined): void {
  if (!canModify(user, kind, rec)) throw new Error(LOCK_ERROR);
}
