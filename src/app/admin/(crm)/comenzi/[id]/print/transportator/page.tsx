import type { Metadata } from "next";
import QRCode from "qrcode";
import { notFound } from "next/navigation";
import type { CarrierData, OrderData, TemplateData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { getStampSrc } from "@/lib/tms/stamp";
import { tms } from "@/lib/tms/store";
import { uploadUrl } from "@/lib/tms/upload-link";
import { PrintToolbar } from "../../../_components/DocFrame";
import { OrderDoc } from "../../../_components/OrderDoc";
import { DEFAULT_TERMS_CARRIER } from "../../../_components/terms";

export const metadata: Metadata = { title: "Comandă de transport" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const o = await store.get<OrderData>(id);
  if (!o || o.kind !== "order") notFound();
  const [company, partner, tpl] = await Promise.all([
    getCompany(store),
    o.data.carrierId ? store.get<CarrierData>(o.data.carrierId) : null,
    store.list<TemplateData>("template", { where: { key: "terms_carrier", lang: "ro" }, limit: 1 }),
  ]);
  const stampSrc = await getStampSrc(store);
  const terms = tpl.rows[0]?.data.body?.trim() || DEFAULT_TERMS_CARRIER;
  const href = uploadUrl(id);
  const qrSvg = await QRCode.toString(href, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  return (
    <>
      <PrintToolbar backHref={`/admin/comenzi/${id}`} title={`Comandă de transport ${o.number ?? ""}`} />
      <OrderDoc kind="carrier" number={o.number} order={o.data} company={company} partner={partner?.data ?? null} terms={terms} qrSvg={qrSvg} uploadHref={href} stampSrc={stampSrc} />
    </>
  );
}
