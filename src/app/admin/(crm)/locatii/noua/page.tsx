import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { LocationForm } from "../LocationForm";

export const metadata: Metadata = { title: "Adaugă locație" };

export default async function NewLocationPage() {
  await tms();
  return (
    <>
      <PageHeader title="Adaugă locație" crumbs={[{ href: "/admin/locatii", label: "Locații salvate" }, { label: "Adaugă" }]} />
      <LocationForm />
    </>
  );
}
