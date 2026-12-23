/**
 * OAuth 2.1 helpers for the Claude connector — SERVER ONLY (no cookies here: Claude's backend calls these endpoints).
 * Endpoints: /.well-known/oauth-*, /api/oauth/{register,authorize,token}, consent screen at /admin/oauth/consent.
 */
import { demoAccountingPassword, isAdminDemo } from "@/lib/admin/demo";
import { fallbackAuthor, getLoginMode } from "@/lib/admin/auth";
import { effectiveOwnerIds } from "@/lib/admin/owner";
import { DEMO_ACCOUNTING_SUBJECT, FALLBACK_SUBJECT } from "@/lib/admin/session";
import { getUserRepository } from "@/lib/leads/repository";
import type { UserRole } from "@/lib/leads/schema";
import { getSetting, saveSetting } from "@/lib/tms/settings";
import { getTmsStore } from "@/lib/tms/store";
import type { Actor, TmsStore } from "@/lib/tms/types";
import { verifyToken, type ClientPayload } from "./tokens";

if (typeof window !== "undefined") {
  throw new Error("lib/mcp/oauth must never be bundled for the browser");
}

export const MCP_SCOPE = "mcp";
export const CLAUDE_SETTING_KEY = "claude_integration";

/* ───────────── origin + CORS ───────────── */

/** Public origin of this deployment, from the proxy headers (Vercel) → request URL → NEXT_PUBLIC_SITE_URL. */
export function originOf(req: { headers: Headers; url?: string }): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host) {
    const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host) ? "http" : "https");
    return `${proto}://${host.split(",")[0].trim()}`;
  }
  try {
    if (req.url) return new URL(req.url).origin;
  } catch {}
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
}

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
  "Access-Control-Max-Age": "86400",
};

export const corsPreflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", Pragma: "no-cache", ...CORS_HEADERS, ...extra },
  });
}

export const oauthError = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);

/* ───────────── redirect URIs + clients ───────────── */

/** Claude's own callbacks (web, desktop and mobile apps all go through these) + local testing tools. */
const FIXED_REDIRECTS = new Set(["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"]);

function extraRedirects(): string[] {
  return (process.env.MCP_ALLOWED_REDIRECT_URIS ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const isLocalHost = (h: string) => h === "localhost" || h === "127.0.0.1" || h === "[::1]";

/** Open registration is restricted to known callbacks, so a stranger cannot register their own redirect and phish a consent. */
export function redirectUriAllowed(uri: string): boolean {
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  if (FIXED_REDIRECTS.has(uri) || extraRedirects().includes(uri)) return true;
  // loopback (MCP Inspector, Claude Code CLI …) — any port/path, http allowed
  if (u.protocol === "http:" && isLocalHost(u.hostname)) return true;
  return false;
}

export type ClientInfo = { clientId: string; name: string; redirectUris: string[] };

export async function clientFromId(clientId: string | null | undefined): Promise<ClientInfo | null> {
  const p: ClientPayload | null = await verifyToken(clientId, "client");
  if (!p || !Array.isArray(p.ru) || !p.ru.length) return null;
  return { clientId: clientId!, name: p.n || "Claude", redirectUris: p.ru };
}

export type AuthRequest = {
  client: ClientInfo;
  redirectUri: string;
  state?: string;
  codeChallenge: string;
  scope: string;
  resource?: string;
};

export type AuthRequestResult =
  | { ok: true; req: AuthRequest }
  /** `redirectable`: the redirect_uri is trusted, so the error may be sent back to the client. */
  | { ok: false; error: string; description: string; redirectable: boolean; redirectUri?: string; state?: string };

/** Validates an /authorize request (query or hidden form fields). */
export async function validateAuthRequest(get: (k: string) => string | null | undefined): Promise<AuthRequestResult> {
  const client = await clientFromId(get("client_id"));
  if (!client) return { ok: false, error: "invalid_client", description: "client_id necunoscut sau invalid. Adaugă din nou conectorul în Claude.", redirectable: false };
  const redirectUri = get("redirect_uri") ?? "";
  if (!client.redirectUris.includes(redirectUri) || !redirectUriAllowed(redirectUri)) {
    return { ok: false, error: "invalid_request", description: "redirect_uri nu este înregistrat.", redirectable: false };
  }
  const state = get("state") ?? undefined;
  const fail = (error: string, description: string): AuthRequestResult => ({ ok: false, error, description, redirectable: true, redirectUri, state });
  if (get("response_type") !== "code") return fail("unsupported_response_type", "Doar response_type=code este acceptat.");
  const cc = get("code_challenge") ?? "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(cc) || get("code_challenge_method") !== "S256") return fail("invalid_request", "PKCE cu metoda S256 este obligatoriu.");
  const scope = (get("scope") ?? "").split(/\s+/).filter(Boolean).filter((s) => s === MCP_SCOPE).join(" ") || MCP_SCOPE;
  return { ok: true, req: { client, redirectUri, state, codeChallenge: cc, scope, resource: get("resource") ?? undefined } };
}

/* ───────────── generation (global revoke) ───────────── */

type ClaudeSetting = { generation: number; revokedAt?: string; revokedBy?: string };

export async function getGeneration(store: TmsStore): Promise<number> {
  const s = await getSetting<ClaudeSetting>(store, CLAUDE_SETTING_KEY, { generation: 0 });
  return Number.isInteger(s.generation) ? s.generation : 0;
}

/** Invalidates every code / access / refresh token issued so far. Not possible in demo mode (read-only store). */
export async function bumpGeneration(store: TmsStore, actor: Actor): Promise<number> {
  if (isAdminDemo()) throw new Error("Mod demo — doar citire.");
  const next = (await getGeneration(store)) + 1;
  await saveSetting(store, CLAUDE_SETTING_KEY, { generation: next, revokedAt: new Date().toISOString(), revokedBy: actor.name }, actor);
  return next;
}

/* ───────────── users ───────────── */

export type McpUser = { id: string | null; subject: string; name: string; email?: string; role: UserRole; isOwner: boolean; fallback: boolean };

/** Same rules as getCurrentUser() (auth.ts), but from a token subject instead of the session cookie. */
export async function resolveUserBySubject(subject: string): Promise<McpUser | null> {
  if (subject === DEMO_ACCOUNTING_SUBJECT) {
    return demoAccountingPassword() ? { id: null, subject, name: "Contabilitate (demo)", role: "accounting", isOwner: false, fallback: true } : null;
  }
  if (subject === FALLBACK_SUBJECT) {
    if ((await getLoginMode()) !== "fallback") return null;
    return { id: null, subject, name: fallbackAuthor(), role: "admin", isOwner: true, fallback: true };
  }
  const users = await getUserRepository();
  if (!users) return null;
  try {
    const user = await users.getById(subject);
    if (!user || !user.active) return null;
    let isOwner = user.owner === true;
    if (!isOwner && user.role === "admin") {
      try {
        isOwner = effectiveOwnerIds(await users.list()).has(user.id);
      } catch {
        isOwner = false;
      }
    }
    return { id: user.id, subject, name: user.name, email: user.email, role: user.role, isOwner, fallback: false };
  } catch (err) {
    console.error("[mcp] user lookup failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Store + generation check shared by the token endpoint and the MCP route. Null store = not configured. */
export async function currentGeneration(): Promise<{ store: TmsStore; generation: number } | null> {
  const store = await getTmsStore();
  if (!store) return null;
  try {
    return { store, generation: await getGeneration(store) };
  } catch (err) {
    console.error("[mcp] generation lookup failed:", err instanceof Error ? err.message : err);
    return null;
  }
}
