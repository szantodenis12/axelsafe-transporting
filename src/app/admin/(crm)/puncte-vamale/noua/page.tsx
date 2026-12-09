import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { CustomsForm } from "../CustomsForm";

export const metadata: Metadata = { title: "Adaugă punct vamal" };

export default async function NewCustomsPage() {
  await tms();
  return (
    <>
      <PageHeader title="Adaugă punct vamal" crumbs={[{ href: "/admin/puncte-vamale", label: "Puncte vamale" }, { label: "Adaugă" }]} />
      <CustomsForm />
    </>
  );
}
