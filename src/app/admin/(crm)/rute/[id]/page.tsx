import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive, MessageCircle } from "lucide-react";
import { EventLog, Notice, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton, CopyText } from "@/components/admin/kit/client";
import { googleDirectionsUrl, MAX_GOOGLE_WAYPOINTS } from "@/lib/tms/geo";
import type { RouteData } from "@/lib/tms/kinds";
import { hasTruckProvider } from "@/lib/tms/routing";
import { tms } from "@/lib/tms/store";
import { archiveRoute } from "../actions";
import { loadLocationPicks } from "../_locations";
import { RouteEditor } from "../RouteEditor";

export const metadata: Metadata = { title: "Rută" };

export default async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<RouteData>(id);
  if (!rec || rec.kind !== "route") notFound();
  const [events, locations] = await Promise.all([store.events(id), loadLocationPicks(store)]);
  const d = rec.data;
  const url = googleDirectionsUrl(d.points);
  const tooMany = d.points.length - 2 > MAX_GOOGLE_WAYPOINTS;
  const text = `Ruta ${d.name}${d.distanceKm ? ` (${Math.round(d.distanceKm)} km)` : ""}:\n${url ?? ""}`;
  return (
    <>
      <PageHeader
        title={d.name}
        crumbs={[{ href: "/admin/rute", label: "Rute" }, { label: d.name }]}
        actions={
          <ActionButton action={archiveRoute} fields={{ id }} confirm="Arhivezi ruta? Nu va mai apărea în liste." className="a-btn a-btn-danger">
            <Archive size={15} aria-hidden /> Arhivează
          </ActionButton>
        }
      />
      {url ? (
        <Panel title="Trimite la șofer" subtitle="Link Google Maps cu traseul, ca să-l deschidă direct în telefon." className="mb-6">
          <div className="flex flex-wrap items-center gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm">
              <MessageCircle size={14} aria-hidden /> Trimite pe WhatsApp
            </a>
            <CopyText text={url} label="Copiază linkul Google Maps" />
            <a href={url} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm a-btn-ghost">
              Deschide în Google Maps
            </a>
          </div>
          {tooMany ? (
            <div className="mt-3">
              <Notice tone="amber">Ruta are {d.points.length - 2} puncte intermediare. Google Maps acceptă maximum {MAX_GOOGLE_WAYPOINTS} în link, deci traseul din link poate fi diferit.</Notice>
            </div>
          ) : null}
        </Panel>
      ) : null}
      <div className="space-y-6">
        <RouteEditor id={id} initial={d} locations={locations} truckProvider={hasTruckProvider()} />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={{ name: "Denumire", distanceKm: "Distanță (km)", durationMin: "Durată (min)" }} />
        </Panel>
      </div>
    </>
  );
}
