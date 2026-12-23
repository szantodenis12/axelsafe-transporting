/** RFC 7591 dynamic client registration — stateless: the client_id IS the signed {redirect_uris, name} blob. */
import { clientFromId, corsPreflight, json, oauthError, redirectUriAllowed } from "@/lib/mcp/oauth";
import { nowS, signToken } from "@/lib/mcp/tokens";

export function OPTIONS() {
  return corsPreflight();
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return oauthError("invalid_client_metadata", "Corpul cererii trebuie să fie JSON.");
  }
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every((u) => typeof u === "string" && u.length < 500)) {
    return oauthError("invalid_redirect_uri", "redirect_uris lipsește sau este invalid.");
  }
  const bad = (uris as string[]).find((u) => !redirectUriAllowed(u));
  if (bad) return oauthError("invalid_redirect_uri", `redirect_uri nepermis: ${bad.slice(0, 120)}. Sunt acceptate doar adresele Claude (claude.ai / claude.com) și localhost.`);
  const method = body.token_endpoint_auth_method;
  if (method !== undefined && method !== "none") return oauthError("invalid_client_metadata", "Doar token_endpoint_auth_method=none (client public + PKCE) este acceptat.");
  const name = (typeof body.client_name === "string" ? body.client_name : "Claude").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 80) || "Claude";
  const iat = nowS();
  let clientId: string;
  try {
    clientId = await signToken({ t: "client", ru: uris as string[], n: name, iat });
  } catch (err) {
    console.error("[mcp] register failed:", err instanceof Error ? err.message : err);
    return oauthError("server_error", "Integrarea nu este configurată (ADMIN_SESSION_SECRET).", 500);
  }
  if (!(await clientFromId(clientId))) return oauthError("server_error", "Nu am putut crea clientul.", 500);
  return json(
    {
      client_id: clientId,
      client_id_issued_at: iat,
      client_name: name,
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "mcp",
    },
    201,
  );
}
