/**
 * Serves an uploaded TMS document to a signed-in admin: GET /admin/fisiere?path=<recordId>/<file>[&download=1]
 * (Supabase Storage is private; the local dev driver stores under .data/tms-files.)
 */
import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/admin/auth";
import { getTmsStore } from "@/lib/tms/store";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!canAccess(user.role, "/admin/fisiere")) return new NextResponse("Forbidden", { status: 403 });
  const p = request.nextUrl.searchParams.get("path") ?? "";
  if (!/^[0-9a-f-]{36}\/[\w.\-]+$/i.test(p)) return new NextResponse("Bad path", { status: 400 });
  const store = await getTmsStore();
  if (!store) return new NextResponse("Store not configured", { status: 503 });
  const file = await store.readFile(p);
  if (!file) return new NextResponse("Not found", { status: 404 });
  const name = p.split("/")[1].replace(/^\d+-/, "");
  const disposition = request.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "Content-Type": file.type,
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
