import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive } from "lucide-react";
import { EventLog, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { CustomsData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { archiveCustoms } from "../actions";
import { CustomsForm } from "../CustomsForm";

export const metadata: Metadata = { title: "Punct vamal" };

export default async function CustomsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<CustomsData>(id);
  if (!rec || rec.kind !== "customs") notFound();
  const events = await store.events(id);
  return (
    <>
      <PageHeader
        title={rec.data.name}
        subtitle={[rec.data.address, rec.data.city].filter(Boolean).join(", ")}
        crumbs={[{ href: "/admin/puncte-vamale", label: "Puncte vamale" }, { label: rec.data.name }]}
        actions={
          <ActionButton action={archiveCustoms} fields={{ id }} confirm="Arhivezi punctul vamal? Nu va mai apărea în liste." className="a-btn a-btn-danger">
            <Archive size={15} /> Arhivează
          </ActionButton>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <CustomsForm id={id} data={rec.data} />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={{ name: "Denumire", code: "Cod", address: "Adresă", city: "Localitate", country: "Țară", schedule: "Program" }} />
        </Panel>
      </div>
    </>
  );
}
