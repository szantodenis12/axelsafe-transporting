import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, Printer } from "lucide-react";
import { EventLog, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { CmrData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { archiveCmr } from "../actions";
import { CmrForm } from "../CmrForm";

export const metadata: Metadata = { title: "CMR" };

export default async function CmrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<CmrData>(id);
  if (!rec || rec.kind !== "cmr") notFound();
  const events = await store.events(id);
  return (
    <>
      <PageHeader
        title={`CMR ${rec.number ?? ""}`}
        subtitle={`${rec.data.sender.name} → ${rec.data.consignee.name}`}
        crumbs={[{ href: "/admin/cmr", label: "CMR" }, { label: rec.number ?? "CMR" }]}
        actions={
          <>
            {rec.data.orderId ? (
              <Link href={`/admin/comenzi/${rec.data.orderId}`} className="a-btn">
                Vezi comanda
              </Link>
            ) : null}
            <Link href={`/admin/cmr/${id}/print`} target="_blank" className="a-btn a-btn-primary">
              <Printer size={15} /> Printează CMR
            </Link>
            <ActionButton action={archiveCmr} fields={{ id }} confirm="Arhivezi CMR-ul?" className="a-btn a-btn-danger">
              <Archive size={15} /> Arhivare
            </ActionButton>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <CmrForm id={id} number={rec.number} initial={rec.data} cancelHref="/admin/cmr" />
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={{ sender: "Expeditor", consignee: "Destinatar", goods: "Mărfuri", plate: "Nr. auto" }} />
        </Panel>
      </div>
    </>
  );
}
