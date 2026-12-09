import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { OrderForm } from "../../_components/OrderForm";
import { loadFormOptions } from "../../_components/options";

export const metadata: Metadata = { title: "Editare comandă" };

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const [rec, options] = await Promise.all([store.get<OrderData>(id), loadFormOptions(store, "order")]);
  if (!rec || rec.kind !== "order") notFound();
  return (
    <>
      <PageHeader title={`Editare ${rec.number ?? "comandă"}`} crumbs={[{ href: "/admin/comenzi", label: "Comenzi" }, { href: `/admin/comenzi/${id}`, label: rec.number ?? "Comandă" }, { label: "Editare" }]} />
      <OrderForm id={id} number={rec.number} status={rec.status ?? "pending"} initial={rec.data} options={options} link={{}} cancelHref={`/admin/comenzi/${id}`} />
    </>
  );
}
