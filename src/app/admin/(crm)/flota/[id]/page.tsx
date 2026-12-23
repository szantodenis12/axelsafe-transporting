import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ExternalLink, FileText, Pencil, Trash2, Upload } from "lucide-react";
import { DataTable, DescList, EmptyState, EventLog, Field, PageHeader, Panel, StatusBadge, Tabs, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { fmtByCurrency, fmtDate, fmtDateTime, fmtInt, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { OWNERSHIP, VEHICLE_ALERT_TYPES, VEHICLE_STATUS, routeLabel, today, type ExpenseData, type OrderData, type VehicleData, type VendorInvoiceData } from "@/lib/tms/kinds";
import { addMonths, estimateOdometer, fuelFills, fuelStats, orderOnVehicle, planStatus, positionKm, sortedReadings } from "@/lib/tms/fleet";
import { tms } from "@/lib/tms/store";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import type { TmsRecord } from "@/lib/tms/types";
import { archiveVehicle, deleteVehicleAlert, deleteVehicleDoc, saveVehicleAlert, toggleVehicleAlert, uploadVehicleDoc } from "../actions";
import { CostPerKmPanel } from "../../cheltuieli/CostPerKmPanel";
import { AlertsManager } from "../AlertsManager";
import { KilometrajTab } from "../KilometrajTab";
import { MentenantaTab } from "../MentenantaTab";
import { fileHref, nextAlert, normPlate } from "../shared";

export const metadata: Metadata = { title: "Vehicul" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const DOC_TYPES = ["CIV", "Certificat de înmatriculare", "Copie conformă", "Asigurare CMR", "Licență transport", "Altele"];
const FIELD_LABELS: Record<string, string> = { plate: "Nr. înmatriculare", make: "Marcă / Model", status: "Status", ownerName: "Proprietar", driverIds: "Șoferi", driverId: "Șofer", type: "Tip", vin: "VIN", alerts: "Alerte", odometer: "Kilometraj", maintenance: "Mentenanță", files: "Documente", notes: "Observații" };

export default async function VehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = ["info", "alerte", "kilometraj", "mentenanta", "documente", "comenzi", "cheltuieli", "istoric"].includes(one(sp.tab)) ? one(sp.tab) : "info";
  const { store } = await tms();
  const rec = await store.get<VehicleData>(id);
  if (!rec || rec.kind !== "vehicle") notFound();
  const v = rec.data;
  const plate = normPlate(v.plate);

  const base = `/admin/flota/${id}`;
  const openAlerts = (v.alerts ?? []).filter((a) => !a.done).length;

  // Tab data (only what the tab needs)
  let orders: TmsRecord<OrderData>[] = [];
  let expenses: TmsRecord<ExpenseData>[] = [];
  if (tab === "comenzi") {
    const { rows } = await store.list<OrderData>("order", { search: v.plate, limit: 200, order: "created_desc" });
    orders = rows.filter((o) => normPlate(o.data.vehicle?.plate) === plate || o.data.vehicle?.vehicleId === id);
  }
  if (tab === "cheltuieli") expenses = (await store.all<ExpenseData>("expense", { vehicleId: id })).sort((a, b) => b.data.date.localeCompare(a.data.date));
  let fleetOrders: TmsRecord<OrderData>[] = [];
  let fuelExpenses: TmsRecord<ExpenseData>[] = [];
  let fuelInvoices: TmsRecord<VendorInvoiceData>[] = [];
  if (tab === "kilometraj" || tab === "mentenanta") fleetOrders = (await store.all<OrderData>("order")).filter((o) => orderOnVehicle(o.data, id, v.plate));
  if (tab === "kilometraj") [fuelExpenses, fuelInvoices] = await Promise.all([store.all<ExpenseData>("expense", { vehicleId: id }), store.all<VendorInvoiceData>("vendor_invoice", { vehicleId: id })]);
  const nowIso = today();
  const est = tab === "kilometraj" || tab === "mentenanta" ? estimateOdometer(rec, fleetOrders) : null;
  const events = tab === "istoric" ? await store.events(id) : [];
  const driverIds = vehicleDriverIds(v);
  const drivers = driverIds.length && tab === "info" ? (await store.getMany<{ name: string }>(driverIds)).filter((x) => x.kind === "driver") : [];

  const tabs = [
    { key: "info", label: "Informații", href: base },
    { key: "alerte", label: "Alerte / expirări", href: `${base}?tab=alerte`, count: openAlerts },
    { key: "kilometraj", label: "Kilometraj", href: `${base}?tab=kilometraj` },
    { key: "mentenanta", label: "Mentenanță", href: `${base}?tab=mentenanta`, count: v.maintenance?.length },
    { key: "documente", label: "Documente", href: `${base}?tab=documente`, count: v.files?.length },
    { key: "comenzi", label: "Comenzi", href: `${base}?tab=comenzi` },
    { key: "cheltuieli", label: "Cheltuieli", href: `${base}?tab=cheltuieli` },
    { key: "istoric", label: "Istoric", href: `${base}?tab=istoric` },
  ];

  const orderCols: Column<TmsRecord<OrderData>>[] = [
    {
      key: "nr",
      label: "Nr. comandă",
      render: (o) => (
        <Link href={`/admin/comenzi/${o.id}`} className="row-link">
          {o.number ?? o.title ?? "—"}
        </Link>
      ),
    },
    { key: "date", label: "Data", render: (o) => fmtDate(o.data.date) },
    {
      key: "route",
      label: "Traseu",
      render: (o) => {
        const r = routeLabel(o.data.stops ?? []);
        return `${r.from} → ${r.to}`;
      },
    },
    { key: "client", label: "Client", hideBelow: "md", render: (o) => <span className="muted">{o.title ?? "—"}</span> },
    { key: "status", label: "Status", render: (o) => <StatusBadge kind="order" status={o.status} /> },
  ];
  const expCols: Column<TmsRecord<ExpenseData>>[] = [
    { key: "date", label: "Data", render: (e) => fmtDate(e.data.date) },
    {
      key: "cat",
      label: "Categorie",
      render: (e) => (
        <Link href={`/admin/cheltuieli/${e.id}`} className="row-link">
          {e.data.category}
        </Link>
      ),
    },
    { key: "vendor", label: "Furnizor", hideBelow: "md", render: (e) => <span className="muted">{e.data.vendorName ?? "—"}</span> },
    { key: "amount", label: "Sumă", num: true, render: (e) => <span className="tabular whitespace-nowrap">{fmtMoney(e.data.amount, e.data.currency)}</span> },
    { key: "status", label: "Plată", render: (e) => <StatusBadge kind="expense" status={e.status} /> },
  ];
  const fileCols: Column<NonNullable<VehicleData["files"]>[number]>[] = [
    {
      key: "name",
      label: "Fișier",
      render: (f) => (
        <a href={fileHref(f.path)} target="_blank" rel="noreferrer" className="row-link inline-flex items-center gap-1.5">
          <FileText size={14} aria-hidden /> {f.name.replace(/^\d+-/, "")} <ExternalLink size={12} aria-hidden />
        </a>
      ),
    },
    { key: "type", label: "Tip document", render: (f) => f.docType ?? "—" },
    { key: "at", label: "Încărcat", hideBelow: "md", render: (f) => <span className="muted">{fmtDateTime(f.uploadedAt)}</span> },
    {
      key: "del",
      label: "",
      render: (f) => (
        <span className="flex justify-end">
          <ActionButton action={deleteVehicleDoc} fields={{ id, path: f.path }} confirm="Ștergi documentul?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon">
            <Trash2 size={14} aria-label="Șterge documentul" />
          </ActionButton>
        </span>
      ),
    },
  ];

  const next = nextAlert(v.alerts);
  return (
    <>
      <PageHeader
        title={v.plate}
        subtitle={[v.make, v.type, v.ownerName].filter(Boolean).join(" · ")}
        badge={<StatusBadge kind="vehicle" status={v.status} />}
        crumbs={[{ href: "/admin/flota", label: "Flotă" }, { label: v.plate }]}
        actions={
          <>
            <Link href={`${base}/editeaza`} className="a-btn">
              <Pencil size={15} /> Modifică
            </Link>
            <ActionButton action={archiveVehicle} fields={{ id }} confirm="Arhivezi vehiculul? Nu va mai apărea în liste." className="a-btn a-btn-danger">
              <Archive size={15} /> Arhivează
            </ActionButton>
          </>
        }
      />
      <Tabs tabs={tabs} active={tab} />

      {tab === "info" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Date generale">
            <DescList
              items={[
                { label: "Nr. înmatriculare", value: v.plate },
                { label: "Marcă / Model", value: v.make },
                { label: "Tip vehicul", value: v.type },
                { label: "Serie șasiu (VIN)", value: v.vin },
                { label: "Status", value: VEHICLE_STATUS[v.status] },
                { label: "Tip proprietate", value: v.ownership ? OWNERSHIP[v.ownership] : undefined },
                { label: "Proprietar", value: v.ownerId ? <Link href={`/admin/transportatori/${v.ownerId}`} className="row-link">{v.ownerName ?? "Transportator"}</Link> : v.ownerName },
                { label: driverIds.length > 1 ? "Șoferi" : "Șofer", value: driverIds.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{driverIds.map((did) => <Link key={did} href={`/admin/angajati/${did}`} className="row-link">{drivers.find((x) => x.id === did)?.data.name ?? "Șofer"}</Link>)}</span> : undefined },
                { label: "Următoarea expirare", value: next ? `${next.type} · ${fmtDate(next.expiry)}` : undefined },
              ]}
            />
          </Panel>
          <Panel title="Date tehnice">
            <DescList
              items={[
                { label: "Prima înmatriculare", value: v.firstRegistration ? fmtDate(v.firstRegistration) : undefined },
                { label: "Combustibil", value: v.fuel },
                { label: "Normă EURO", value: v.euro },
                { label: "Masă maximă", value: v.maxWeightKg != null ? `${fmtInt(v.maxWeightKg)} kg` : undefined },
                { label: "Sarcină utilă", value: v.payloadKg != null ? `${fmtInt(v.payloadKg)} kg` : undefined },
                { label: "Nr. paleți", value: v.pallets },
                { label: "Dimensiuni (L × l × h)", value: v.length || v.width || v.height ? `${v.length ?? "—"} × ${v.width ?? "—"} × ${v.height ?? "—"} m` : undefined },
                { label: "GPS", value: v.gps?.provider || v.gps?.deviceId ? [v.gps?.provider, v.gps?.deviceId].filter(Boolean).join(" · ") : undefined },
              ]}
            />
          </Panel>
          {v.notes ? (
            <Panel title="Observații" className="lg:col-span-2">
              <p className="whitespace-pre-wrap text-[0.9375rem] text-ink-2">{v.notes}</p>
            </Panel>
          ) : null}
        </div>
      ) : null}

      {tab === "alerte" ? (
        <AlertsManager id={id} alerts={v.alerts ?? []} suggestions={VEHICLE_ALERT_TYPES} editId={one(sp.alert) || undefined} tabHref={`${base}?tab=alerte`} save={saveVehicleAlert} toggle={toggleVehicleAlert} remove={deleteVehicleAlert} showKm />
      ) : null}

      {tab === "kilometraj" && est ? (
        <KilometrajTab id={id} est={est} positions={positionKm(rec, fleetOrders, est.base?.date)} stats={fuelStats(fuelFills(id, fuelExpenses, fuelInvoices), nowIso)} readings={sortedReadings(v)} />
      ) : null}

      {tab === "mentenanta" && est ? (
        <MentenantaTab
          id={id}
          currentKm={est.km}
          estimated={est.trips.length > 0}
          plans={(v.maintenance ?? []).map((p) => planStatus(p, est.km, nowIso))}
          editId={one(sp.plan) || undefined}
          doneId={one(sp.done) || undefined}
          tabHref={`${base}?tab=mentenanta`}
        />
      ) : null}

      {tab === "documente" ? (
        <div className="space-y-6">
          <Panel flush title="Documente">
            <DataTable columns={fileCols} rows={v.files ?? []} rowKey={(f) => f.path} empty={<EmptyState icon={FileText} title="Niciun document încărcat" text="Încarcă CIV, certificatul de înmatriculare, copia conformă sau polițele." />} />
          </Panel>
          <ActionForm action={uploadVehicleDoc} resetOnSuccess className="contents">
            <input type="hidden" name="id" value={id} />
            <Panel title="Încarcă document" subtitle="PDF, JPG, PNG, WEBP, HEIC sau XML, maximum 20 MB.">
              <div className="grid grid-cols-12 gap-x-4 gap-y-4">
                <Field label="Tip document" name="docType" className="col-span-12 sm:col-span-5">
                  <select id="docType" name="docType" className="a-select" defaultValue="CIV">
                    {DOC_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Fișier" name="file" required className="col-span-12 sm:col-span-7">
                  <input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xml" className="a-input" required />
                  <FieldError name="file" />
                </Field>
              </div>
              <div className="mt-4 flex justify-end">
                <SubmitButton>
                  <Upload size={15} /> Încarcă
                </SubmitButton>
              </div>
            </Panel>
          </ActionForm>
        </div>
      ) : null}

      {tab === "comenzi" ? (
        <Panel flush title="Comenzi cu acest vehicul" subtitle={`Comenzi în care numărul ${v.plate} este trecut la vehicul.`}>
          <DataTable columns={orderCols} rows={orders} rowKey={(o) => o.id} empty={<EmptyState title="Nicio comandă pentru acest vehicul" />} />
        </Panel>
      ) : null}

      {tab === "cheltuieli" ? (
        <div className="space-y-6">
        <Suspense fallback={<Panel title="Cost pe km pe camion"><p className="text-[0.875rem] text-ink-3">Se calculează…</p></Panel>}>
          <CostPerKmPanel store={store} vehicleId={id} from={addMonths(nowIso, -3)} to={nowIso} />
        </Suspense>
        <Panel
          flush
          title="Cheltuieli"
          subtitle={expenses.length ? `Total: ${fmtByCurrency(sumByCurrency(expenses.map((e) => ({ amount: e.data.amount, currency: e.data.currency }))))}` : undefined}
          actions={
            <Link href={`/admin/cheltuieli/noua?vehicleId=${id}`} className="a-btn a-btn-sm">
              Adaugă cheltuială
            </Link>
          }
        >
          <DataTable columns={expCols} rows={expenses} rowKey={(e) => e.id} empty={<EmptyState title="Nicio cheltuială înregistrată pentru acest vehicul" />} />
        </Panel>
        </div>
      ) : null}

      {tab === "istoric" ? (
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      ) : null}
    </>
  );
}
