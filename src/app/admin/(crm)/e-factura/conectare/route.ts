/** GET /admin/e-factura/conectare: starts the ANAF OAuth flow (admin / accounting only). */
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/admin/auth";
import { isAdminDemo } from "@/lib/admin/demo";
import { authorizeUrl, isAnafConfigured } from "@/lib/anaf/oauth";

const STATE_COOKIE = "anaf_oauth_state";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/admin/login?next=%2Fadmin%2Fe-factura", request.url));
  if (!canAccess(user.role, "/admin/e-factura")) return new NextResponse("Forbidden", { status: 403 });
  const back = (q: string) => NextResponse.redirect(new URL(`/admin/e-factura?${q}`, request.url));
  if (isAdminDemo()) return back("anaf=demo");
  if (!isAnafConfigured()) return back("anaf=not_configured");

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/admin/e-factura", maxAge: 600 });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
