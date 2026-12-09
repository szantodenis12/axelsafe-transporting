import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { QuoteData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { loadFormOptions } from "../../../comenzi/_components/options";
import { QuoteForm } from "../../QuoteForm";

export const metadata: Metadata = { title: "Editare cotație" };

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const [rec, options] = await Promise.all([store.get<QuoteData>(id), loadFormOptions(store, "quote")]);
  if (!rec || rec.kind !== "quote") notFound();
  return (
    <>
      <PageHeader title={`Editare ${rec.number ?? "cotație"}`} crumbs={[{ href: "/admin/cotatii", label: "Cotații" }, { href: `/admin/cotatii/${id}`, label: rec.number ?? "Cotație" }, { label: "Editare" }]} />
      <QuoteForm id={id} number={rec.number} status={rec.status ?? "available"} initial={rec.data} options={options} cancelHref={`/admin/cotatii/${id}`} />
    </>
  );
}
