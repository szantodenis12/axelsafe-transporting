/**
 * GET /admin/facturi/[id]/xml: e-Factura UBL 2.1 (CIUS-RO 1.0.1) for a client invoice. Admin session required.
 * Upload it manually in ANAF SPV until the automatic connection is configured.
 */
import { NextResponse, type NextRequest } from "next/server";
import { canAccess } from "@/lib/admin/access";
import { getCurrentUser } from "@/lib/admin/auth";
import { getTmsStore } from "@/lib/tms/store";
import { getCompany } from "@/lib/tms/settings";
import type { ClientData, InvoiceData } from "@/lib/tms/kinds";
import { buildInvoiceUbl } from "@/lib/anaf/ubl";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  if (!canAccess(user.role, `/admin/facturi/${(await ctx.params).id}/xml`)) return new NextResponse("Forbidden", { status: 403 });
  const { id } = await ctx.params;
  const store = await getTmsStore();
  if (!store) return new NextResponse("Store not configured", { status: 503 });
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") return new NextResponse("Not found", { status: 404 });
  const d = rec.data;
  if (d.docType === "proforma") return new NextResponse("Factura proformă nu se transmite în e-Factura.", { status: 409 });

  const [company, client, original] = await Promise.all([getCompany(store), store.get<ClientData>(d.partnerId), d.stornoOf ? store.get<InvoiceData>(d.stornoOf) : Promise.resolve(null)]);
  const { xml } = buildInvoiceUbl({ invoice: rec, company, client, original });

  const safe = (rec.number ?? id).replace(/[^\w.\-]+/g, "_");
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="factura-${safe}.xml"`,
      "Cache-Control": "private, no-store",
    },
  });
}
