import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { seriesFor } from "@/lib/tms/settings";
import { prefillFrom } from "../../parteneri/_shared/partner-io";
import { ClientForm } from "../ClientForm";

export const metadata: Metadata = { title: "Adaugă client" };

export default async function NewClientPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { store } = await tms();
  const sp = await searchParams;
  const series = (await seriesFor(store, "invoice")).map((s) => s.name);
  return (
    <>
      <PageHeader title="Adaugă client" crumbs={[{ href: "/admin/clienti", label: "Clienți" }, { label: "Adaugă" }]} />
      <ClientForm prefill={prefillFrom(sp)} series={series} />
    </>
  );
}
