/** GET /admin/e-factura/callback: ANAF redirects here after the certificate login. Verifies state, stores the tokens. */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/admin/access";
import { actorOf, getCurrentUser } from "@/lib/admin/auth";
import { isAdminDemo } from "@/lib/admin/demo";
import { AnafNotConnectedError, exchangeCode, isAnafConfigured, saveConnection } from "@/lib/anaf/oauth";
import { getTmsStore } from "@/lib/tms/store";

const STATE_COOKIE = "anaf_oauth_state";

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/admin/login?next=%2Fadmin%2Fe-factura", request.url));
  if (!canAccess(user.role, "/admin/e-factura")) return new NextResponse("Forbidden", { status: 403 });

  const done = (q: string) => {
    const res = NextResponse.redirect(new URL(`/admin/e-factura?${q}`, request.url));
    res.cookies.set(STATE_COOKIE, "", { httpOnly: true, path: "/admin/e-factura", maxAge: 0 });
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  };
  const fail = (reason: string) => done(`anaf=error&reason=${encodeURIComponent(reason)}`);

  if (isAdminDemo() || !isAnafConfigured()) return fail("not_configured");
  const sp = request.nextUrl.searchParams;
  if (sp.get("error")) return fail("denied");
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  const state = sp.get("state");
  if (!expected || !state || !sameSecret(expected, state)) return fail("state");
  const code = sp.get("code");
  if (!code) return fail("no_code");

  try {
    const store = await getTmsStore();
    if (!store) return fail("no_store");
    const tokens = await exchangeCode(code);
    await saveConnection(store, actorOf(user), tokens, user.name);
    return done("anaf=connected");
  } catch (err) {
    console.error("[anaf] callback failed:", err instanceof Error ? err.name : "error");
    return fail(err instanceof AnafNotConnectedError ? "refused" : "failed");
  }
}
