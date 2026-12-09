import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import type { VendorData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { VendorForm } from "../../VendorForm";

export const metadata: Metadata = { title: "Editează furnizor" };

export default async function EditVendorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<VendorData>(id);
  if (!rec || rec.kind !== "vendor") notFound();
  return (
    <>
      <PageHeader title="Editează furnizor" subtitle={rec.data.name} crumbs={[{ href: "/admin/furnizori", label: "Furnizori" }, { href: `/admin/furnizori/${id}`, label: rec.data.name }, { label: "Editare" }]} />
      <VendorForm id={id} data={rec.data} />
    </>
  );
}
