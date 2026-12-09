import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { prefillFrom } from "../../parteneri/_shared/partner-io";
import { CarrierForm } from "../CarrierForm";

export const metadata: Metadata = { title: "Adaugă transportator" };

export default async function NewCarrierPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await tms();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Adaugă transportator" crumbs={[{ href: "/admin/transportatori", label: "Transportatori" }, { label: "Adaugă" }]} />
      <CarrierForm prefill={prefillFrom(sp)} />
    </>
  );
}
