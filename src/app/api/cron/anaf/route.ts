/** GET /api/cron/anaf: daily. Renews the token, polls sent invoices, imports received ones. Bearer CRON_SECRET only. */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isAdminDemo } from "@/lib/admin/demo";
import { AnafNotConnectedError, getAccessToken, isAnafConfigured } from "@/lib/anaf/oauth";
import { SYSTEM_ACTOR, pollSentInvoices, syncReceivedInvoices } from "@/lib/anaf/service";
import { getTmsStore } from "@/lib/tms/store";

export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const got = request.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: NextRequest) {
  if (!authorized(request)) return json({ error: "unauthorized" }, 401);
  if (isAdminDemo() || !isAnafConfigured()) return json({ skipped: "not_configured" });
  const store = await getTmsStore();
  if (!store) return json({ skipped: "no_store" });
  try {
    await getAccessToken(store, SYSTEM_ACTOR); // renews when close to expiry
    const polled = await pollSentInvoices(store, SYSTEM_ACTOR);
    const received = await syncReceivedInvoices(store, SYSTEM_ACTOR);
    return json({ ok: true, polled, received });
  } catch (err) {
    if (err instanceof AnafNotConnectedError) return json({ skipped: "not_connected" });
    console.error("[cron anaf]", err instanceof Error ? err.message : "error");
    return json({ error: "failed" }, 500);
  }
}
