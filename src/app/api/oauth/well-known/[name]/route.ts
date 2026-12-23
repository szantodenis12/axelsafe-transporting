/**
 * OAuth discovery documents, served at /.well-known/* through rewrites in next.config.ts:
 *   /.well-known/oauth-protected-resource[/api/mcp]   → name "protected-resource"   (RFC 9728)
 *   /.well-known/oauth-authorization-server[/…]       → name "authorization-server" (RFC 8414)
 *   /.well-known/openid-configuration                 → same document (some clients probe it)
 */
import { corsPreflight, json, MCP_SCOPE, originOf } from "@/lib/mcp/oauth";

export function OPTIONS() {
  return corsPreflight();
}

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const origin = originOf(req);
  if (name === "protected-resource") {
    return json(
      {
        resource: `${origin}/api/mcp`,
        authorization_servers: [origin],
        bearer_methods_supported: ["header"],
        scopes_supported: [MCP_SCOPE],
        resource_name: "AXEL SAFE — platforma de transport",
      },
      200,
      { "Cache-Control": "public, max-age=300" },
    );
  }
  if (name === "authorization-server") {
    return json(
      {
        issuer: origin,
        authorization_endpoint: `${origin}/api/oauth/authorize`,
        token_endpoint: `${origin}/api/oauth/token`,
        registration_endpoint: `${origin}/api/oauth/register`,
        response_types_supported: ["code"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"],
        scopes_supported: [MCP_SCOPE],
        authorization_response_iss_parameter_supported: true,
      },
      200,
      { "Cache-Control": "public, max-age=300" },
    );
  }
  return json({ error: "not_found" }, 404);
}
