import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { prefillFrom } from "../../parteneri/_shared/partner-io";
import { VendorForm } from "../VendorForm";

export const metadata: Metadata = { title: "Adaugă furnizor" };

export default async function NewVendorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await tms();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Adaugă furnizor" crumbs={[{ href: "/admin/furnizori", label: "Furnizori" }, { label: "Adaugă" }]} />
      <VendorForm prefill={prefillFrom(sp)} />
    </>
  );
}
