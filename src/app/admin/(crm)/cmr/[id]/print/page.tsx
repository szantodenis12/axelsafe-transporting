import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CmrData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { CmrSheet } from "../../../comenzi/_components/CmrSheet";
import { PrintToolbar } from "../../../comenzi/_components/DocFrame";

export const metadata: Metadata = { title: "CMR" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<CmrData>(id);
  if (!rec || rec.kind !== "cmr") notFound();
  return (
    <>
      <PrintToolbar backHref={`/admin/cmr/${id}`} backLabel="Înapoi la CMR" title={`CMR ${rec.number ?? ""}`} />
      <CmrSheet cmr={rec.data} number={rec.number} />
    </>
  );
}
