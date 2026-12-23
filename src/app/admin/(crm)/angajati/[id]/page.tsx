import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, Pencil } from "lucide-react";
import { Badge, DescList, EventLog, PageHeader, Panel, Tabs } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { fmtDate } from "@/lib/tms/format";
import type { DriverData, VehicleData } from "@/lib/tms/kinds";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import { tms } from "@/lib/tms/store";
import { AlertsManager } from "../../flota/AlertsManager";
import { alertState, daysLabel } from "../../flota/shared";
import { EMPLOYEE_ALERT_TYPES } from "../EmployeeForm";
import { archiveEmployee, deleteEmployeeAlert, saveEmployeeAlert, toggleEmployeeAlert } from "../actions";

export const metadata: Metadata = { title: "Angajat" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const FIELD_LABELS: Record<string, string> = { name: "Nume", type: "Funcție", active: "Activ", phone: "Telefon", email: "E-mail", licence: "Permis", alerts: "Alerte", hiredAt: "Data angajării", notes: "Observații" };

export default async function EmployeePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = ["info", "alerte", "istoric"].includes(one(sp.tab)) ? one(sp.tab) : "info";
  const { store } = await tms();
  const rec = await store.get<DriverData>(id);
  if (!rec || rec.kind !== "driver") notFound();
  const d = rec.data;
  const base = `/admin/angajati/${id}`;
  const events = tab === "istoric" ? await store.events(id) : [];
  const vehicles = tab === "info" ? (await store.all<VehicleData>("vehicle")).filter((x) => vehicleDriverIds(x.data).includes(id)).sort((a, b) => a.data.plate.localeCompare(b.data.plate, "ro")) : [];
  const lic = d.licence;
  const licState = lic?.expiry ? alertState({ expiry: lic.expiry, daysBefore: 30 }) : null;
  return (
    <>
      <PageHeader
        title={d.name}
        subtitle={[d.type, d.phone].filter(Boolean).join(" · ")}
        badge={<Badge tone={d.active ? "green" : "grey"}>{d.active ? "Activ" : "Inactiv"}</Badge>}
        crumbs={[{ href: "/admin/angajati", label: "Angajați" }, { label: d.name }]}
        actions={
          <>
            <Link href={`${base}/editeaza`} className="a-btn">
              <Pencil size={15} /> Modifică
            </Link>
            <ActionButton action={archiveEmployee} fields={{ id }} confirm="Arhivezi angajatul? Nu va mai apărea în liste." className="a-btn a-btn-danger">
              <Archive size={15} /> Arhivează
            </ActionButton>
          </>
        }
      />
      <Tabs
        active={tab}
        tabs={[
          { key: "info", label: "Informații", href: base },
          { key: "alerte", label: "Alerte / expirări", href: `${base}?tab=alerte`, count: (d.alerts ?? []).filter((a) => !a.done).length },
          { key: "istoric", label: "Istoric", href: `${base}?tab=istoric` },
        ]}
      />
      {tab === "info" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Date generale">
            <DescList
              items={[
                { label: "Nume", value: d.name },
                { label: "Funcție", value: d.type },
                { label: "Telefon", value: d.phone ? <a href={`tel:${d.phone}`} className="row-link">{d.phone}</a> : undefined },
                { label: "E-mail", value: d.email ? <a href={`mailto:${d.email}`} className="row-link">{d.email}</a> : undefined },
                { label: "Data angajării", value: d.hiredAt ? fmtDate(d.hiredAt) : undefined },
              ]}
            />
          </Panel>
          <Panel title="Permis de conducere">
            <DescList
              items={[
                { label: "Serie / număr", value: lic?.number },
                { label: "Categorii", value: lic?.categories?.join(", ") },
                {
                  label: "Expiră la",
                  value: lic?.expiry && licState ? (
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {fmtDate(lic.expiry)} <Badge tone={licState.tone}>{licState.label}</Badge>
                      <span className="text-[0.8125rem] text-ink-3">{daysLabel(licState.days)}</span>
                    </span>
                  ) : undefined,
                },
              ]}
            />
          </Panel>
          {d.type === "Șofer" || vehicles.length ? (
            <Panel title="Vehicule asociate" className="lg:col-span-2">
              {vehicles.length ? (
                <ul className="flex flex-wrap gap-2">
                  {vehicles.map((x) => (
                    <li key={x.id}>
                      <Link href={`/admin/flota/${x.id}`} className="a-btn a-btn-sm">
                        {x.data.plate} · {x.data.make}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[0.875rem] text-ink-3">Niciun vehicul asociat. Alege șoferii în formularul vehiculului din Flotă.</p>
              )}
            </Panel>
          ) : null}
          {d.notes ? (
            <Panel title="Observații" className="lg:col-span-2">
              <p className="whitespace-pre-wrap text-[0.9375rem] text-ink-2">{d.notes}</p>
            </Panel>
          ) : null}
        </div>
      ) : null}
      {tab === "alerte" ? (
        <AlertsManager id={id} alerts={d.alerts ?? []} suggestions={EMPLOYEE_ALERT_TYPES} editId={one(sp.alert) || undefined} tabHref={`${base}?tab=alerte`} save={saveEmployeeAlert} toggle={toggleEmployeeAlert} remove={deleteEmployeeAlert} />
      ) : null}
      {tab === "istoric" ? (
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      ) : null}
    </>
  );
}
