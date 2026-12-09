import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ClientData, OrderData, TemplateData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { PrintToolbar } from "../../../_components/DocFrame";
import { OrderDoc } from "../../../_components/OrderDoc";
import { DEFAULT_TERMS_CLIENT } from "../../../_components/terms";

export const metadata: Metadata = { title: "Confirmare comandă" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const o = await store.get<OrderData>(id);
  if (!o || o.kind !== "order") notFound();
  const [company, partner, tpl] = await Promise.all([
    getCompany(store),
    o.data.clientId ? store.get<ClientData>(o.data.clientId) : null,
    store.list<TemplateData>("template", { where: { key: "terms_client", lang: "ro" }, limit: 1 }),
  ]);
  const terms = tpl.rows[0]?.data.body?.trim() || DEFAULT_TERMS_CLIENT;
  const logoUrl = company.logoPath ? `/admin/fisiere?path=${encodeURIComponent(company.logoPath)}` : undefined;
  return (
    <>
      <PrintToolbar backHref={`/admin/comenzi/${id}`} title={`Confirmare comandă ${o.number ?? ""}`} />
      <OrderDoc kind="client" number={o.number} order={o.data} company={company} partner={partner?.data ?? null} terms={terms} logoUrl={logoUrl} />
    </>
  );
}
