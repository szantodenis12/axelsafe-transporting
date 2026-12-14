/**
 * ANAF OAuth2 (IdP logincert.anaf.ro): authorize URL, code exchange, refresh, encrypted token storage. SERVER ONLY.
 * Facts: docs/anaf-efactura.md. Tokens are secrets: never logged, never returned to the client.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { siteUrl } from "@/lib/site";
import { getSetting, saveSetting } from "@/lib/tms/settings";
import type { Actor, TmsStore } from "@/lib/tms/types";

if (typeof window !== "undefined") {
  throw new Error("lib/anaf/oauth must never be bundled for the browser");
}

const AUTHORIZE_URL = "https://logincert.anaf.ro/anaf-oauth2/v1/authorize";
const TOKEN_URL = "https://logincert.anaf.ro/anaf-oauth2/v1/token";
const SETTING_KEY = "anaf_oauth";
const DAY = 86_400_000;
const REFRESH_WHEN_ACCESS_LEFT_DAYS = 10;
const EXPIRING_REFRESH_DAYS = 30;
const REFRESH_LIFETIME_DAYS = 365;
const ACCESS_FALLBACK_DAYS = 90;
const TIMEOUT_MS = 30_000;

export type AnafEnv = "test" | "prod";

export class AnafNotConnectedError extends Error {
  constructor(message = "Conexiunea cu ANAF SPV nu este activă. Conectează-te din pagina e-Factura.") {
    super(message);
    this.name = "AnafNotConnectedError";
  }
}

/* ───────── config ───────── */

export const anafEnv = (): AnafEnv => (process.env.ANAF_ENV?.trim().toLowerCase() === "prod" ? "prod" : "test");
const clientId = () => process.env.ANAF_CLIENT_ID?.trim();
const clientSecret = () => process.env.ANAF_CLIENT_SECRET?.trim();
export const redirectUri = () => process.env.ANAF_REDIRECT_URI?.trim() || `${siteUrl}/admin/e-factura/callback`;
export const isAnafConfigured = () => Boolean(clientId() && clientSecret());

/* ───────── token encryption (AES-256-GCM, key = HKDF-SHA256(ADMIN_SESSION_SECRET, "anaf-oauth-v1")) ───────── */

function key(): Buffer {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!secret) throw new Error("ADMIN_SESSION_SECRET lipsește: tokenurile ANAF nu pot fi protejate.");
  return Buffer.from(hkdfSync("sha256", secret, Buffer.alloc(0), "anaf-oauth-v1", 32));
}

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${body.toString("base64url")}`;
}

function decrypt(blob: string): string {
  const [v, iv, tag, body] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new AnafNotConnectedError("Tokenurile salvate nu pot fi citite. Reconectează-te la SPV.");
  try {
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    throw new AnafNotConnectedError("Tokenurile salvate nu pot fi citite. Reconectează-te la SPV.");
  }
}

/* ───────── stored state ───────── */

type Stored = {
  access?: string;
  refresh?: string;
  accessExpiresAt?: string;
  refreshExpiresAt?: string;
  connectedAt?: string;
  connectedBy?: string;
  lastRefreshAt?: string;
  env?: AnafEnv;
};

const load = (store: TmsStore) => getSetting<Stored>(store, SETTING_KEY, {});
const save = (store: TmsStore, actor: Actor, s: Stored) => saveSetting(store, SETTING_KEY, JSON.parse(JSON.stringify(s)) as Record<string, unknown>, actor);

export async function disconnect(store: TmsStore, actor: Actor): Promise<void> {
  await save(store, actor, {});
}

/* ───────── OAuth calls ───────── */

export function authorizeUrl(state: string): string {
  const id = clientId();
  if (!id) throw new Error("ANAF_CLIENT_ID lipsește.");
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", id);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("token_content_type", "jwt");
  u.searchParams.set("state", state);
  return u.toString();
}

type TokenResponse = { access: string; refresh: string; accessExpiresAt: string; refreshExpiresAt: string };

/** `exp` (seconds) of a JWT, or undefined. The signature is not verified: ANAF issued it to us over TLS. */
function jwtExp(token: string): number | undefined {
  const part = token.split(".")[1];
  if (!part) return undefined;
  try {
    const payload = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : undefined;
  } catch {
    return undefined;
  }
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  const id = clientId();
  const secret = clientSecret();
  if (!id || !secret) throw new Error("ANAF nu este configurat (ANAF_CLIENT_ID / ANAF_CLIENT_SECRET).");
  let res: Response;
  try {
    res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ ...params, token_content_type: "jwt" }).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new Error("ANAF nu răspunde. Încearcă din nou în câteva minute.");
  }
  if (!res.ok) {
    // Body is deliberately not logged or surfaced: it can echo request parameters.
    if (res.status === 400 || res.status === 401) throw new AnafNotConnectedError("ANAF a refuzat autorizarea (cod expirat sau invalid). Conectează-te din nou.");
    throw new Error(`ANAF a răspuns cu eroare (${res.status}).`);
  }
  const j = (await res.json().catch(() => null)) as { access_token?: unknown; refresh_token?: unknown } | null;
  if (!j || typeof j.access_token !== "string" || typeof j.refresh_token !== "string") throw new Error("Răspuns ANAF neașteptat la autorizare.");
  const now = Date.now();
  const aExp = jwtExp(j.access_token);
  const rExp = jwtExp(j.refresh_token);
  return {
    access: j.access_token,
    refresh: j.refresh_token,
    accessExpiresAt: new Date(aExp ? aExp * 1000 : now + ACCESS_FALLBACK_DAYS * DAY).toISOString(),
    refreshExpiresAt: new Date(rExp ? rExp * 1000 : now + REFRESH_LIFETIME_DAYS * DAY).toISOString(),
  };
}

export const exchangeCode = (code: string) => tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
export const refresh = (refreshToken: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

/** Saves the tokens of a fresh authorization (callback). */
export async function saveConnection(store: TmsStore, actor: Actor, t: TokenResponse, connectedBy: string): Promise<void> {
  const now = new Date().toISOString();
  await save(store, actor, {
    access: encrypt(t.access),
    refresh: encrypt(t.refresh),
    accessExpiresAt: t.accessExpiresAt,
    refreshExpiresAt: t.refreshExpiresAt,
    connectedAt: now,
    connectedBy,
    lastRefreshAt: now,
    env: anafEnv(),
  });
}

/**
 * Valid access token. Refreshes (and stores the rotated pair) when it expires within 10 days.
 * Throws AnafNotConnectedError when there is no connection or the refresh token is gone.
 */
export async function getAccessToken(store: TmsStore, actor: Actor): Promise<string> {
  const s = await load(store);
  if (!s.access || !s.refresh || !s.accessExpiresAt || !s.refreshExpiresAt) throw new AnafNotConnectedError();
  const now = Date.now();
  const refreshExpired = Date.parse(s.refreshExpiresAt) <= now;
  const accessLeft = Date.parse(s.accessExpiresAt) - now;
  if (accessLeft > REFRESH_WHEN_ACCESS_LEFT_DAYS * DAY) return decrypt(s.access);
  if (refreshExpired) {
    if (accessLeft > 0) return decrypt(s.access);
    throw new AnafNotConnectedError("Conexiunea cu SPV a expirat. Reconectează-te cu certificatul digital.");
  }
  try {
    const t = await refresh(decrypt(s.refresh));
    await save(store, actor, { ...s, access: encrypt(t.access), refresh: encrypt(t.refresh), accessExpiresAt: t.accessExpiresAt, refreshExpiresAt: t.refreshExpiresAt, lastRefreshAt: new Date().toISOString() });
    return t.access;
  } catch (err) {
    if (err instanceof AnafNotConnectedError) throw err;
    if (accessLeft > 0) return decrypt(s.access); // transient failure: the old token still works
    throw err;
  }
}

export type ConnectionState = "not_configured" | "not_connected" | "connected" | "expiring" | "expired";
export type ConnectionStatus = { state: ConnectionState; accessExpiresAt?: string; refreshExpiresAt?: string; connectedAt?: string; connectedBy?: string; env: AnafEnv };

export async function connectionStatus(store: TmsStore): Promise<ConnectionStatus> {
  const env = anafEnv();
  if (!isAnafConfigured()) return { state: "not_configured", env };
  const s = await load(store);
  if (!s.access || !s.refresh || !s.refreshExpiresAt) return { state: "not_connected", env };
  const base = { accessExpiresAt: s.accessExpiresAt, refreshExpiresAt: s.refreshExpiresAt, connectedAt: s.connectedAt, connectedBy: s.connectedBy, env: s.env ?? env };
  const left = Date.parse(s.refreshExpiresAt) - Date.now();
  if (left <= 0) return { state: "expired", ...base };
  return { state: left <= EXPIRING_REFRESH_DAYS * DAY ? "expiring" : "connected", ...base };
}

/** Demo preview: simulated, nothing is stored. */
export function demoConnection(): ConnectionStatus {
  const now = Date.now();
  return { state: "connected", accessExpiresAt: new Date(now + 90 * DAY).toISOString(), refreshExpiresAt: new Date(now + 365 * DAY).toISOString(), connectedAt: new Date(now - 12 * DAY).toISOString(), connectedBy: "Demo", env: "test" };
}
