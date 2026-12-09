import { NextResponse, type NextRequest } from "next/server";
import { requireAdmin } from "@/lib/admin/auth";
import { ALERT_TABS, computeAlerts, type AlertTab } from "@/lib/tms/alerts";
import { tms } from "@/lib/tms/store";

/** GET /admin/alerte/export[?tab=fleet] → UTF-8 (BOM) CSV with ";" separator for Romanian Excel. */
export async function GET(request: NextRequest) {
  await requireAdmin("/admin/alerte");
  const { store } = await tms();
  const tabParam = request.nextUrl.searchParams.get("tab") ?? "";
  const tab = (Object.keys(ALERT_TABS) as AlertTab[]).find((k) => k === tabParam);
  const alerts = (await computeAlerts(store)).filter((a) => !tab || a.tab === tab);

  // Neutralise spreadsheet formulas, then quote.
  const cell = (v: string | number | undefined) => {
    let s = v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = ["Categorie", "Nivel", "Titlu", "Detaliu", "Data", "Zile", "Link"];
  const lines = [
    header.map(cell).join(";"),
    ...alerts.map((a) => [ALERT_TABS[a.tab], a.level === "overdue" ? "Depășit" : "În curând", a.title, a.detail, a.date.split("-").reverse().join("."), String(a.days), `${request.nextUrl.origin}${a.href}`].map((v) => cell(v)).join(";")),
  ];
  const stamp = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="alerte-${stamp}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
