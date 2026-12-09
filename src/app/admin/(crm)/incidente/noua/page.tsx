import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { IncidentForm } from "../IncidentForm";
import { incidentOptions } from "../options";

export const metadata: Metadata = { title: "Adaugă incident" };

export default async function NewIncidentPage() {
  const { store } = await tms();
  const opts = await incidentOptions(store);
  return (
    <>
      <PageHeader title="Adaugă incident" crumbs={[{ href: "/admin/incidente", label: "Incidente" }, { label: "Adaugă" }]} />
      <IncidentForm {...opts} />
    </>
  );
}
