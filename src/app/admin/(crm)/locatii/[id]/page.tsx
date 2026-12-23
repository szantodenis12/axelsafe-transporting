import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive, MapPinned } from "lucide-react";
import { EventLog, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { LocationData } from "@/lib/tms/kinds";
import { mapsUrl } from "@/lib/tms/maps";
import { tms } from "@/lib/tms/store";
import { archiveLocation } from "../actions";
import { LocationForm } from "../LocationForm";

export const metadata: Metadata = { title: "Locație" };

export default async function LocationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<LocationData>(id);
  if (!rec || rec.kind !== "location") notFound();
  const events = await store.events(id);
  return (
    <>
      <PageHeader
        title={rec.data.company || rec.data.address}
        subtitle={`${rec.data.address}, ${rec.data.city} (${rec.data.country})`}
        crumbs={[{ href: "/admin/locatii", label: "Locații salvate" }, { label: rec.title ?? "Locație" }]}
        actions={
          <>
          <a href={mapsUrl(rec.data)} target="_blank" rel="noopener noreferrer" className="a-btn">
            <MapPinned size={15} aria-hidden /> Deschide în Google Maps
          </a>
          <ActionButton action={archiveLocation} fields={{ id }} confirm="Arhivezi locația? Nu va mai apărea în liste." className="a-btn a-btn-danger">
            <Archive size={15} /> Arhivează
          </ActionButton>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <LocationForm id={id} data={rec.data} />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={{ company: "Companie", address: "Adresă", city: "Localitate", country: "Țară", contact: "Contact" }} />
        </Panel>
      </div>
    </>
  );
}
