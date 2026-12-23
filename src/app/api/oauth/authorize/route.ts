/**
 * OAuth authorization endpoint. The admin session cookie is scoped to /admin, so this route only validates the request
 * and forwards the browser to the consent screen under /admin (the proxy sends signed-out users to the login first
 * and brings them back here with the full query string).
 */
import { NextResponse } from "next/server";
import { originOf, validateAuthRequest } from "@/lib/mcp/oauth";

const page = (title: string, text: string) =>
  new Response(
    `<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><body style="font-family:system-ui,sans-serif;max-width:480px;margin:15vh auto;padding:0 20px;color:#111"><h1 style="font-size:1.25rem">${title}</h1><p>${text}</p></body></html>`,
    { status: 400, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const result = await validateAuthRequest((k) => url.searchParams.get(k));
  if (!result.ok) {
    if (result.redirectable && result.redirectUri) {
      const back = new URL(result.redirectUri);
      back.searchParams.set("error", result.error);
      back.searchParams.set("error_description", result.description);
      if (result.state) back.searchParams.set("state", result.state);
      return NextResponse.redirect(back, 302);
    }
    return page("Cerere de autorizare invalidă", esc(result.description));
  }
  const consent = new URL("/admin/oauth/consent", originOf(req));
  consent.search = url.search;
  return NextResponse.redirect(consent, 302);
}
