import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CarrierData, OrderData } from "@/lib/tms/kinds";
import { today } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { CmrSheet } from "../../../_components/CmrSheet";
import { PrintToolbar } from "../../../_components/DocFrame";
import { cmrFromOrder } from "../../../_components/cmr";

export const metadata: Metadata = { title: "CMR" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const o = await store.get<OrderData>(id);
  if (!o || o.kind !== "order") notFound();
  const carrier = o.data.carrierId ? await store.get<CarrierData>(o.data.carrierId) : null;
  const cmr = cmrFromOrder(o.data, carrier?.data, today());
  return (
    <>
      <PrintToolbar backHref={`/admin/comenzi/${id}`} title={`CMR · ${o.number ?? ""}`} />
      <CmrSheet cmr={cmr} number={o.number} />
    </>
  );
}
