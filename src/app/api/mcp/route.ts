/**
 * Remote MCP server (Streamable HTTP, stateless, JSON responses) for Claude custom connectors.
 * Auth: OAuth 2.1 bearer token issued by /api/oauth/token (see docs/claude-integration.md).
 * A fresh McpServer + transport is created per request, so it runs on Vercel serverless without sticky sessions.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CORS_HEADERS, corsPreflight, currentGeneration, originOf, resolveUserBySubject } from "@/lib/mcp/oauth";
import { registerTools } from "@/lib/mcp/tools";
import { verifyToken } from "@/lib/mcp/tokens";

export const maxDuration = 60;

function unauthorized(origin: string, error?: string, description?: string) {
  const parts = [`resource_metadata="${origin}/.well-known/oauth-protected-resource"`];
  if (error) parts.push(`error="${error}"`);
  if (description) parts.push(`error_description="${description}"`);
  return new Response(JSON.stringify({ error: error ?? "unauthorized", error_description: description ?? "Autentificare necesară." }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": `Bearer ${parts.join(", ")}`, "Cache-Control": "no-store", ...CORS_HEADERS },
  });
}

async function handle(req: Request): Promise<Response> {
  const origin = originOf(req);
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(header);
  if (!m) return unauthorized(origin);

  const claims = await verifyToken(m[1], "at");
  if (!claims) return unauthorized(origin, "invalid_token", "Token invalid sau expirat.");
  const cur = await currentGeneration();
  if (!cur) return new Response(JSON.stringify({ error: "server_error", error_description: "Baza de date nu este configurată." }), { status: 503, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
  if (claims.g !== cur.generation) return unauthorized(origin, "invalid_token", "Accesul Claude a fost revocat. Conectează-te din nou.");
  const user = await resolveUserBySubject(claims.sub);
  if (!user) return unauthorized(origin, "invalid_token", "Contul nu mai este activ.");

  const server = new McpServer({ name: "axel-safe", version: "1.0.0" }, { instructions: "Platforma de transport AXEL SAFE (în română). Folosește uneltele pentru a căuta și citi comenzi, facturi, flotă și alerte, sau pentru a crea task-uri, note și cotații. Include linkurile (url) în răspunsuri. Acțiunile de scriere sunt înregistrate pe numele utilizatorului conectat." });
  registerTools(server, { store: cur.store, user, actor: { id: user.id, name: `${user.name} (via Claude)` }, origin });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    const res = await transport.handleRequest(req, { authInfo: { token: m[1], clientId: claims.cid, scopes: claims.sc.split(" "), expiresAt: claims.exp } });
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
    headers.set("Cache-Control", "no-store");
    return new Response(res.body, { status: res.status, headers });
  } catch (err) {
    console.error("[mcp] request failed:", err instanceof Error ? err.message : err);
    return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: "Eroare internă." }, id: null }), { status: 500, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
  }
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
export const OPTIONS = () => corsPreflight();
