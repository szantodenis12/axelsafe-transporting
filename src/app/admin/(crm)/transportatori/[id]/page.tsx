import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Receipt, Truck as TruckIcon, FileText } from "lucide-react";
import { Badge, DataTable, EventLog, Kpi, Notice, PageHeader, Panel, StatusBadge, Tabs, type Column } from "@/components/admin/kit";
import { daysUntil, fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { COUNTRIES, type CarrierData, type CarrierInvoiceData, type OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { BlockPanel, BlockedBadge, PartnerActions, PartnerFiles, PartnerInfo } from "../../parteneri/_shared/PartnerView";

export const metadata: Metadata = { title: "Transportator" };

const TABS = ["info", "vehicule", "comenzi", "facturi", "documente", "istoric"] as const;
type Tab = (typeof TABS)[number];
const CARRIER_DOC_TYPES = ["Asigurare CMR", "Licență transport", "Copie conformă", "Contract", "Altul"] as const;
const FIELD_LABELS: Record<string, string> = { name: "Denumire", vatNumber: "CUI", address: "Adresă", contacts: "Contacte", banks: "Conturi bancare", blocked: "Blocat", fleetTypes: "Tipuri de flotă", cmrInsurance: "Asigurare CMR", licenceExpiry: "Licență valabilă până la" };

type VehicleLite = { plate?: string; type?: string; trailerPlate?: string; make?: string; model?: string; status?: string };

function ExpiryLine({ label, date }: { label: string; date?: string }) {
  const days = daysUntil(date);
  if (days === null) return null;
  if (days < 0) return <Notice tone="red" title={`${label}: expirată la ${fmtDate(date)}`}>A expirat de {-days} {-days === 1 ? "zi" : "zile"}. Cere un document actualizat înainte de comenzi noi.</Notice>;
  if (days <= 30) return <Notice tone="amber" title={`${label}: expiră la ${fmtDate(date)}`}>Mai sunt {days} {days === 1 ? "zi" : "zile"}.</Notice>;
  return null;
}

export default async function CarrierPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const tab: Tab = (TABS as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : "info";
  const { store } = await tms();
  const rec = await store.get<CarrierData>(id);
  if (!rec || rec.kind !== "carrier") notFound();
  const d = rec.data;

  const [vehicles, orders, invoices, events] = await Promise.all([
    store.all<VehicleLite>("vehicle", { ownerId: id }),
    store.all<OrderData>("order", { carrierId: id }),
    store.all<CarrierInvoiceData>("carrier_invoice", { partnerId: id }),
    tab === "istoric" ? store.events(id) : Promise.resolve([]),
  ]);
  orders.sort((a, b) => (b.data.date ?? "").localeCompare(a.data.date ?? ""));
  invoices.sort((a, b) => (b.data.issueDate ?? "").localeCompare(a.data.issueDate ?? ""));
  const href = (t: Tab) => `/admin/transportatori/${id}${t === "info" ? "" : `?tab=${t}`}`;

  const costs = sumByCurrency(orders.filter((o) => o.status !== "cancelled").map((o) => ({ amount: o.data.carrier?.price ?? 0, currency: o.data.carrier?.currency ?? "EUR" })));
  const open = invoices.filter((i) => i.status !== "paid" && i.data.totals.total - i.data.paid > 0.004);
  const toPay = sumByCurrency(open.map((i) => ({ amount: i.data.totals.total - i.data.paid, currency: i.data.currency })));

  const orderCols: Column<TmsRecord<OrderData>>[] = [
    { key: "nr", label: "Comandă", render: (o) => <Link className="row-link" href={`/admin/comenzi/${o.id}`}>{o.number ?? "—"}</Link> },
    { key: "date", label: "Data", render: (o) => fmtDate(o.data.date) },
    { key: "route", label: "Traseu", hideBelow: "md", render: (o) => <span className="muted">{o.data.route?.from || o.data.route?.to ? `${o.data.route?.from ?? "?"} → ${o.data.route?.to ?? "?"}` : "—"}</span> },
    { key: "status", label: "Status", render: (o) => <StatusBadge kind="order" status={o.status} /> },
    { key: "cost", label: "Cost transport", num: true, render: (o) => <span className="tabular whitespace-nowrap">{fmtMoney(o.data.carrier?.price, o.data.carrier?.currency)}</span> },
  ];
  const invCols: Column<TmsRecord<CarrierInvoiceData>>[] = [
    { key: "nr", label: "Factură", render: (i) => <Link className="row-link" href={`/admin/facturi-transportatori/${i.id}`}>{i.data.invoiceNumber || i.number || "—"}</Link> },
    { key: "date", label: "Emisă", render: (i) => fmtDate(i.data.issueDate) },
    { key: "due", label: "Scadentă", render: (i) => fmtDate(i.data.dueDate) },
    { key: "status", label: "Status", render: (i) => <StatusBadge kind="carrier_invoice" status={i.status} /> },
    { key: "total", label: "Total", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(i.data.totals.total, i.data.currency)}</span> },
    { key: "rest", label: "Rest de plată", num: true, render: (i) => <span className="tabular whitespace-nowrap">{fmtMoney(Math.max(0, i.data.totals.total - i.data.paid), i.data.currency)}</span> },
  ];
  const vehCols: Column<TmsRecord<VehicleLite>>[] = [
    { key: "plate", label: "Nr. înmatriculare", render: (v) => <Link className="row-link" href={`/admin/flota/${v.id}`}>{v.data.plate ?? v.title ?? "—"}</Link> },
    { key: "type", label: "Tip", render: (v) => v.data.type ?? "—" },
    { key: "trailer", label: "Remorcă", hideBelow: "md", render: (v) => v.data.trailerPlate ?? "—" },
    { key: "model", label: "Marcă / model", hideBelow: "md", render: (v) => [v.data.make, v.data.model].filter(Boolean).join(" ") || "—" },
  ];

  const cmr = d.cmrInsurance;
  return (
    <>
      <PageHeader
        title={d.name}
        subtitle={[d.vatNumber, d.address.city].filter(Boolean).join(" · ") || undefined}
        badge={
          <span className="inline-flex flex-wrap gap-2">
            {d.isOwnCompany ? <Badge tone="teal">Flotă proprie</Badge> : null}
            <BlockedBadge d={d} />
          </span>
        }
        crumbs={[{ href: "/admin/transportatori", label: "Transportatori" }, { label: d.name }]}
        actions={
          <>
            <Link href={`/admin/transportatori/${id}/editare`} className="a-btn">
              <Pencil size={15} /> Editare
            </Link>
            <PartnerActions id={id} blocked={d.blocked} />
          </>
        }
      />
      <div className="mb-6 space-y-3 empty:hidden">
        <ExpiryLine label="Asigurarea CMR" date={cmr?.expiry} />
        <ExpiryLine label="Licența de transport" date={d.licenceExpiry} />
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Kpi icon={FileText} label="Comenzi" value={orders.length} hint={`Cost: ${fmtByCurrency(costs)}`} tone="blue" />
        <Kpi icon={Receipt} label="De plătit" value={fmtByCurrency(toPay)} hint={`${open.length} facturi neachitate`} tone={open.length ? "amber" : "green"} />
        <Kpi icon={TruckIcon} label="Vehicule" value={vehicles.length} hint={d.fleetTypes?.length ? d.fleetTypes.slice(0, 2).join(", ") : undefined} tone="teal" />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "info", label: "Informații", href: href("info") },
          { key: "vehicule", label: "Vehicule", href: href("vehicule"), count: vehicles.length },
          { key: "comenzi", label: "Comenzi", href: href("comenzi"), count: orders.length },
          { key: "facturi", label: "Facturi primite", href: href("facturi"), count: invoices.length },
          { key: "documente", label: "Documente", href: href("documente"), count: d.files?.length },
          { key: "istoric", label: "Istoric", href: href("istoric") },
        ]}
      />
      {tab === "info" ? (
        <div className="space-y-6">
          <Panel title="Flotă și rute">
            <dl className="a-dl">
              <div className="col-span-full">
                <dt>Tipuri de flotă</dt>
                <dd>{d.fleetTypes?.length ? <span className="inline-flex flex-wrap gap-1.5">{d.fleetTypes.map((t) => <Badge key={t} tone="blue">{t}</Badge>)}</span> : <span className="text-ink-3">—</span>}</dd>
              </div>
              <div className="col-span-full">
                <dt>Caracteristici</dt>
                <dd>{d.features?.length ? <span className="inline-flex flex-wrap gap-1.5">{d.features.map((t) => <Badge key={t} tone="violet">{t}</Badge>)}</span> : <span className="text-ink-3">—</span>}</dd>
              </div>
              <div className="col-span-full">
                <dt>Țări frecventate</dt>
                <dd>{d.countries?.length ? d.countries.map((c) => COUNTRIES[c] ?? c).join(", ") : <span className="text-ink-3">—</span>}</dd>
              </div>
            </dl>
          </Panel>
          <PartnerInfo
            d={d}
            extra={[
              { label: "Asigurator CMR", value: cmr?.insurer },
              { label: "Nr. poliță CMR", value: cmr?.policy },
              { label: "Suma asigurată CMR", value: cmr?.amount != null ? fmtMoney(cmr.amount, "EUR") : undefined },
              { label: "Asigurare CMR valabilă până la", value: cmr?.expiry ? fmtDate(cmr.expiry) : undefined },
              { label: "Nr. licență de transport", value: d.licenceNumber },
              { label: "Licență valabilă până la", value: d.licenceExpiry ? fmtDate(d.licenceExpiry) : undefined },
            ]}
          />
          <BlockPanel id={id} blocked={d.blocked} />
        </div>
      ) : null}
      {tab === "vehicule" ? (
        <Panel title="Vehicule" flush>
          <DataTable columns={vehCols} rows={vehicles} rowKey={(v) => v.id} empty={<p className="text-[0.875rem] text-ink-3">Niciun vehicul asociat acestui transportator. Vehiculele se adaugă în Flotă.</p>} />
        </Panel>
      ) : null}
      {tab === "comenzi" ? (
        <Panel title="Comenzi" subtitle={orders.length ? `Cost total: ${fmtByCurrency(costs)} (fără TVA, fără comenzi anulate)` : undefined} flush>
          <DataTable columns={orderCols} rows={orders} rowKey={(o) => o.id} empty={<p className="text-[0.875rem] text-ink-3">Nicio comandă dată acestui transportator.</p>} />
        </Panel>
      ) : null}
      {tab === "facturi" ? (
        <Panel title="Facturi primite" subtitle={open.length ? `De plătit: ${fmtByCurrency(toPay)}` : undefined} flush>
          <DataTable columns={invCols} rows={invoices} rowKey={(i) => i.id} empty={<p className="text-[0.875rem] text-ink-3">Nicio factură primită de la acest transportator.</p>} />
        </Panel>
      ) : null}
      {tab === "documente" ? <PartnerFiles id={id} files={d.files} docTypes={CARRIER_DOC_TYPES} /> : null}
      {tab === "istoric" ? (
        <Panel title="Istoric">
          <EventLog events={events} fieldLabels={FIELD_LABELS} />
        </Panel>
      ) : null}
    </>
  );
}
