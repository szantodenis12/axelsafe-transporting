/**
 * Stateless signed tokens for the Claude (MCP) integration — SERVER ONLY.
 *
 * Everything (registered clients, authorization codes, access + refresh tokens) is a signed blob:
 *   `<base64url(JSON payload)>.<base64url(HMAC-SHA256)>`
 * The key is derived (HKDF-SHA256, label "mcp") from ADMIN_SESSION_SECRET, so no extra secret has to be configured and
 * a token can never be confused with an admin session cookie. No database is needed (works in demo mode too);
 * revocation = bump the "generation" stored in Setări (see ./generation.ts), which invalidates every token at once.
 */
import { MIN_SECRET_LENGTH, timingSafeEqualString } from "@/lib/admin/session";

if (typeof window !== "undefined") {
  throw new Error("lib/mcp/tokens must never be bundled for the browser");
}

export const ACCESS_TTL_S = 60 * 60; // 1 h
export const REFRESH_TTL_S = 30 * 24 * 60 * 60; // 30 days
export const CODE_TTL_S = 120; // authorization code: 2 min

export type TokenType = "client" | "code" | "at" | "rt";

export type ClientPayload = { t: "client"; ru: string[]; n: string; iat: number };
export type CodePayload = { t: "code"; exp: number; cid: string; ru: string; cc: string; sub: string; g: number; sc: string };
export type AccessPayload = { t: "at"; exp: number; cid: string; sub: string; g: number; sc: string; role: string };
export type RefreshPayload = { t: "rt"; exp: number; cid: string; sub: string; g: number; sc: string };
type PayloadByType = { client: ClientPayload; code: CodePayload; at: AccessPayload; rt: RefreshPayload };

const enc = new TextEncoder();
const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

let cached: { secret: string; key: Promise<CryptoKey> } | null = null;

function signingKey(): Promise<CryptoKey> | null {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;
  if (cached?.secret === secret) return cached.key;
  const key = (async () => {
    const ikm = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode("axelsafe-admin-v1"), info: enc.encode("mcp") }, ikm, 256);
    return crypto.subtle.importKey("raw", bits, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  })();
  cached = { secret, key };
  return key;
}

export const nowS = () => Math.floor(Date.now() / 1000);

export async function signToken<T extends object>(payload: T): Promise<string> {
  const key = signingKey();
  if (!key) throw new Error("ADMIN_SESSION_SECRET lipsește sau este prea scurt.");
  const body = b64u(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key, enc.encode(body)));
  return `${body}.${b64u(sig)}`;
}

/** Verifies signature, type and (when present) expiry. Returns null for anything invalid. */
export async function verifyToken<K extends TokenType>(token: string | undefined | null, type: K): Promise<PayloadByType[K] | null> {
  if (!token || token.length > 4000) return null;
  const key = signingKey();
  if (!key) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = b64u(new Uint8Array(await crypto.subtle.sign("HMAC", await key, enc.encode(parts[0]))));
  if (!timingSafeEqualString(parts[1], expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { t?: string; exp?: number };
    if (!payload || payload.t !== type) return null;
    if (typeof payload.exp === "number" && payload.exp <= nowS()) return null;
    return payload as PayloadByType[K];
  } catch {
    return null;
  }
}

/** PKCE S256: base64url(sha256(verifier)) must equal the challenge. */
export async function pkceMatches(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
  return timingSafeEqualString(b64u(digest), challenge);
}
