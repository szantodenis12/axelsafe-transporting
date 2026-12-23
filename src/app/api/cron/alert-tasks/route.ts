/** GET /api/cron/alert-tasks: daily. Creates tasks from important alerts (see lib/tms/alert-tasks.ts). Bearer CRON_SECRET only. */
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { syncAlertTasks } from "@/lib/tms/alert-tasks";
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
  const store = await getTmsStore();
  if (!store) return json({ skipped: "no_store" });
  const res = await syncAlertTasks(store);
  return json({ ok: true, ...res });
}
