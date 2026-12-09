import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archive } from "lucide-react";
import { EventLog, PageHeader, Panel, StatusBadge } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { IncidentData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { archiveIncident } from "../actions";
import { IncidentForm } from "../IncidentForm";
import { incidentOptions } from "../options";

export const metadata: Metadata = { title: "Incident" };

const FIELD_LABELS: Record<string, string> = { partnerKind: "Tip partener", partnerName: "Partener", orderId: "Comandă", date: "Data", type: "Tip", description: "Descriere", cost: "Cost", currency: "Monedă", __status: "Status" };

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<IncidentData>(id);
  if (!rec || rec.kind !== "incident") notFound();
  const [opts, events] = await Promise.all([incidentOptions(store), store.events(id)]);
  return (
    <>
      <PageHeader
        title={rec.number ?? "Incident"}
        subtitle={rec.data.partnerName}
        badge={<StatusBadge kind="incident" status={rec.status} />}
        crumbs={[{ href: "/admin/incidente", label: "Incidente" }, { label: rec.number ?? "Incident" }]}
        actions={
          <>
            {rec.data.orderId ? (
              <a href={`/admin/comenzi/${rec.data.orderId}`} className="a-btn">
                Vezi comanda
              </a>
            ) : null}
            <ActionButton action={archiveIncident} fields={{ id }} confirm="Arhivezi incidentul?" className="a-btn a-btn-danger">
              <Archive size={15} /> Arhivează
            </ActionButton>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <IncidentForm id={id} number={rec.number} status={rec.status} data={rec.data} {...opts} />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      </div>
    </>
  );
}
