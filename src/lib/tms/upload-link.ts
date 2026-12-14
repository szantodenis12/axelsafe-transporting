/**
 * Public document-upload link printed as a QR code on the carrier's transport order.
 * The token is an HMAC of the order id (secret = ADMIN_SESSION_SECRET), so nothing is stored and the link
 * cannot be guessed for other orders. URL: /documente/<orderId>/<token>. SERVER ONLY.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { siteUrl } from "@/lib/site";

if (typeof window !== "undefined") {
  throw new Error("lib/tms/upload-link must never be bundled for the browser");
}

function secret() {
  const s = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!s) throw new Error("ADMIN_SESSION_SECRET is not set");
  return s;
}

export function uploadToken(orderId: string): string {
  return createHmac("sha256", secret()).update(`order-docs:v1:${orderId}`).digest("base64url").slice(0, 32);
}

export function verifyUploadToken(orderId: string, token: string): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[\w-]{32}$/.test(token)) return false;
  const a = Buffer.from(uploadToken(orderId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const uploadPath = (orderId: string) => `/documente/${orderId}/${uploadToken(orderId)}`;

/** Absolute URL for the QR code (NEXT_PUBLIC_SITE_URL, else the company domain). */
export const uploadUrl = (orderId: string) => `${siteUrl}${uploadPath(orderId)}`;
