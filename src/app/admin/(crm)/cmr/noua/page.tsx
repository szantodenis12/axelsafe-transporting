import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { today, type CarrierData, type CmrData, type OrderData } from "@/lib/tms/kinds";
import { defaultSeries, peekDocNumber } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { cmrFromOrder } from "../../comenzi/_components/cmr";
import { CmrForm } from "../CmrForm";

export const metadata: Metadata = { title: "Adaugă CMR" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewCmrPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store } = await tms();
  const numberPreview = await defaultSeries(store, "cmr").then((s) => peekDocNumber(store, "cmr", s));
  let initial: CmrData = { sender: { name: "" }, consignee: { name: "" }, pickup: {}, delivery: {}, goods: [], issuedOn: today() };
  let subtitle: string | undefined;
  const orderId = one(sp.orderId);
  if (orderId) {
    const o = await store.get<OrderData>(orderId);
    if (o && o.kind === "order") {
      const carrier = o.data.carrierId ? await store.get<CarrierData>(o.data.carrierId) : null;
      initial = { ...cmrFromOrder(o.data, carrier?.data, today()), orderId };
      subtitle = `Precompletat din comanda ${o.number ?? ""}.`;
    }
  }
  return (
    <>
      <PageHeader title="Adaugă CMR" subtitle={subtitle} crumbs={[{ href: "/admin/cmr", label: "CMR" }, { label: "Adaugă" }]} />
      <CmrForm initial={initial} numberPreview={numberPreview} cancelHref="/admin/cmr" />
    </>
  );
}
