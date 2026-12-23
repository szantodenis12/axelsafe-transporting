/** OAuth token endpoint: authorization_code (PKCE S256) and refresh_token grants. Public clients only. */
import { clientFromId, corsPreflight, currentGeneration, json, oauthError, resolveUserBySubject } from "@/lib/mcp/oauth";
import { ACCESS_TTL_S, nowS, pkceMatches, REFRESH_TTL_S, signToken, verifyToken, type AccessPayload, type RefreshPayload } from "@/lib/mcp/tokens";

export function OPTIONS() {
  return corsPreflight();
}

async function readParams(req: Request): Promise<URLSearchParams> {
  const type = req.headers.get("content-type") ?? "";
  const text = await req.text();
  if (type.includes("application/json")) {
    try {
      const o = JSON.parse(text) as Record<string, unknown>;
      return new URLSearchParams(Object.entries(o).filter(([, v]) => typeof v === "string") as [string, string][]);
    } catch {
      return new URLSearchParams();
    }
  }
  return new URLSearchParams(text);
}

async function issue(sub: string, cid: string, g: number, scope: string, role: string) {
  const now = nowS();
  const at: AccessPayload = { t: "at", exp: now + ACCESS_TTL_S, cid, sub, g, sc: scope, role };
  const rt: RefreshPayload = { t: "rt", exp: now + REFRESH_TTL_S, cid, sub, g, sc: scope };
  return json({ access_token: await signToken(at), token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: await signToken(rt), scope });
}

export async function POST(req: Request) {
  const p = await readParams(req);
  const grant = p.get("grant_type");
  const client = await clientFromId(p.get("client_id"));
  if (!client) return oauthError("invalid_client", "client_id necunoscut.", 401);
  const cur = await currentGeneration();
  if (!cur) return oauthError("server_error", "Baza de date nu este configurată.", 500);

  try {
    if (grant === "authorization_code") {
      const code = await verifyToken(p.get("code"), "code");
      if (!code || code.cid !== client.clientId) return oauthError("invalid_grant", "Cod invalid sau expirat.");
      if (code.g !== cur.generation) return oauthError("invalid_grant", "Conexiunea a fost revocată.");
      if (p.get("redirect_uri") !== code.ru) return oauthError("invalid_grant", "redirect_uri nu corespunde.");
      const verifier = p.get("code_verifier") ?? "";
      if (!(await pkceMatches(verifier, code.cc))) return oauthError("invalid_grant", "Verificarea PKCE a eșuat.");
      const user = await resolveUserBySubject(code.sub);
      if (!user) return oauthError("invalid_grant", "Contul nu mai este activ.");
      return await issue(user.subject, client.clientId, cur.generation, code.sc, user.role);
    }
    if (grant === "refresh_token") {
      const rt = await verifyToken(p.get("refresh_token"), "rt");
      if (!rt || rt.cid !== client.clientId) return oauthError("invalid_grant", "Refresh token invalid sau expirat.");
      if (rt.g !== cur.generation) return oauthError("invalid_grant", "Conexiunea a fost revocată.");
      const user = await resolveUserBySubject(rt.sub);
      if (!user) return oauthError("invalid_grant", "Contul nu mai este activ.");
      return await issue(user.subject, client.clientId, cur.generation, rt.sc, user.role);
    }
  } catch (err) {
    console.error("[mcp] token failed:", err instanceof Error ? err.message : err);
    return oauthError("server_error", "Eroare internă.", 500);
  }
  return oauthError("unsupported_grant_type", "Sunt acceptate authorization_code și refresh_token.");
}
