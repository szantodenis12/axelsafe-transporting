import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { ClientData } from "@/lib/tms/kinds";
import { seriesFor } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { ClientForm } from "../../ClientForm";

export const metadata: Metadata = { title: "Editează client" };

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<ClientData>(id);
  if (!rec || rec.kind !== "client") notFound();
  const series = (await seriesFor(store, "invoice")).map((s) => s.name);
  return (
    <>
      <PageHeader title="Editează client" subtitle={rec.data.name} crumbs={[{ href: "/admin/clienti", label: "Clienți" }, { href: `/admin/clienti/${id}`, label: rec.data.name }, { label: "Editare" }]} />
      <ClientForm id={id} data={rec.data} series={series} />
    </>
  );
}
