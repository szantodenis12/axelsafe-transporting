import type { NextRequest } from "next/server";
import { csvResponse, reportToCsv, type SP } from "../../_lib/core";
import { findReport, runReport } from "../../_lib/registry";

/** GET /admin/rapoarte/<report>/export?<same filters as the page> → CSV (UTF-8 BOM, `;`). Requires an admin session. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ report: string }> }) {
  const def = findReport((await params).report);
  if (!def) return new Response("Raport necunoscut", { status: 404 });
  const sp: SP = {};
  for (const [k, v] of request.nextUrl.searchParams.entries()) sp[k] = v;
  const { p, out } = await runReport(def, sp);
  const range = def.filters.includes("period") ? `_${p.from}_${p.to}` : "";
  const tab = out.tabs?.find((t) => t.key === p.tab)?.key ?? out.tabs?.[0]?.key;
  return csvResponse(`raport-${def.key}${tab ? `-${tab}` : ""}${range}.csv`, reportToCsv(out));
}
