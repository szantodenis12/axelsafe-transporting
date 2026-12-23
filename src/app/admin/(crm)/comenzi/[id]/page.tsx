import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArrowLeft, Copy, FileText, MessageCircle, Pencil, Printer, Repeat2 } from "lucide-react";
import { PageHeader, Panel, StatusBadge, Tabs } from "@/components/admin/kit";
import { ActionButton, ActionForm, AutoSubmitSelect } from "@/components/admin/kit/client";
import { whatsappDigits } from "@/lib/leads/schema";
import { TmsMap, type MapLine, type MapMarker } from "@/components/admin/map/TmsMap";
import { gpsStops, nowMs, orderPath, orderPosition, stopLabel, stopWhen } from "@/lib/tms/order-map";
import { ORDER_STATUS, type RouteData, TRANSPORT_TYPES, type CarrierData, type CarrierInvoiceData, type ClientData, type CustomsData, type InvoiceData, type OrderData, type QuoteData } from "@/lib/tms/kinds";
import { fmtAgo } from "@/lib/tms/format";
import { computeProgress, fmtEta } from "@/lib/tms/progress";
import { refreshLiveEta } from "@/lib/tms/trip-live";
import { getGpsAutoStatus, suggestStatusFromGps } from "@/lib/tms/auto-status";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { archiveOrder, createTransshipment, setOrderStatus } from "../actions";
import { missingDocs } from "../_components/status";
import { orderWaText } from "../_components/texts";
import { TripPanel } from "./TripPanel";
import { DocsTab, HistoryTab, InfoTab, InvoicesTab, StopsTab } from "./Tabs";

export const metadata: Metadata = { title: "Vizualizare comandă" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { store, user } = await tms();
  const o = await store.get<OrderData>(id);
  if (!o || o.kind !== "order") notFound();
  let d = o.data;
  const readOnly = !canModify(user, "order", o);
  const tab = ["info", "stops", "invoices", "docs", "history"].includes(one(sp.tab)) ? one(sp.tab) : "info";

  const customsIds = [...new Set(d.stops.map((s) => s.customsId).filter((x): x is string => !!x))];
  const [client, carrier, events, children, invoices, carrierInvoices, customs, quote, routeRec] = await Promise.all([
    d.clientId ? store.get<ClientData>(d.clientId) : null,
    d.carrierId ? store.get<CarrierData>(d.carrierId) : null,
    store.events(id),
    store.list<OrderData>("order", { where: { parentOrderId: id }, limit: 50 }).then((r) => r.rows),
    d.invoiceIds?.length ? store.getMany<InvoiceData>(d.invoiceIds) : [],
    d.carrierInvoiceIds?.length ? store.getMany<CarrierInvoiceData>(d.carrierInvoiceIds) : [],
    customsIds.length ? store.getMany<CustomsData>(customsIds) : [],
    d.quoteId ? store.get<QuoteData>(d.quoteId) : null,
    d.routeId ? store.get<RouteData>(d.routeId) : null,
  ]);

  const routeData = routeRec?.kind === "route" ? routeRec.data : null;
  const geometry = routeData?.geometry;
  // Live ETA from the routing service (cached 15 min on the order, max ~3 s wait; skipped in demo).
  d = (await refreshLiveEta(store, o, routeData)).data;
  const demo = "demo" in store;
  const gps = await getGpsAutoStatus(store);
  const active = ["pending", "in_progress", "loaded"].includes(o.status ?? "");
  const progress = active ? computeProgress({ d, geometry, route: routeData, now: nowMs() }) : null;
  const suggestion = active && (demo || !gps.enabled) ? suggestStatusFromGps({ status: o.status, data: d }, gps.radiusKm) : null;
  const gstops = gpsStops(d.stops);
  const mapMarkers: MapMarker[] = gstops.map(({ stop, index, pos }) => ({ id: `s${index}`, lat: pos[0], lon: pos[1], kind: stop.kind, label: `${stop.kind === "load" ? "Încărcare" : "Descărcare"}: ${stopLabel(stop)}`, details: [stopWhen(stop), stop.address].filter(Boolean) }));
  const pos = ["pending", "in_progress", "loaded", "unloaded", "docs_pending"].includes(o.status ?? "") ? orderPosition(d, o.status, nowMs(), geometry) : null;
  if (pos) mapMarkers.push({ id: "truck", lat: pos.lat, lon: pos.lon, kind: "truck", label: d.vehicle.plate ? `Camion ${d.vehicle.plate}` : "Camion", details: [pos.real ? `Poziție reală · actualizată ${fmtAgo(pos.at)}` : "Poziție estimată"], live: pos.real });
  const path = orderPath(d, geometry);
  const mapLines: MapLine[] = path.length >= 2 ? [{ id: "route", points: path, tone: geometry ? "blue" : "grey", dashed: !geometry }] : [];
  const trail = (d.positions ?? []).map((p): [number, number] => [p.lat, p.lon]);
  if (trail.length >= 2) mapLines.push({ id: "trail", points: trail, tone: "amber", weight: 2 });

  const missing = missingDocs(d);
  const base = `/admin/comenzi/${id}`;
  const tabHref = (k: string) => `${base}${k === "info" ? "" : `?tab=${k}`}`;

  // WhatsApp to the carrier contact
  const contact = carrier?.data.contacts.find((c) => c.name === d.carrier.contactName) ?? carrier?.data.contacts.find((c) => c.mobile) ?? carrier?.data.contacts[0];
  const digits = whatsappDigits(contact?.mobile || contact?.phone || d.vehicle.driverPhone);
  const waHref = `https://wa.me/${digits ?? ""}?text=${encodeURIComponent(orderWaText(o.number, d))}`;
  const own = d.transportType === "road_own_fleet";

  return (
    <>
      <PageHeader
        title={o.number ?? "Comandă"}
        badge={<StatusBadge kind="order" status={o.status} />}
        subtitle={`${TRANSPORT_TYPES[d.transportType]} · ${d.route?.from ?? "—"} → ${d.route?.to ?? "—"}`}
        crumbs={[{ href: "/admin/comenzi", label: "Comenzi" }, { label: o.number ?? "Comandă" }]}
        actions={
          <>
            <Link href="/admin/comenzi" className="a-btn">
              <ArrowLeft size={15} /> Înapoi
            </Link>
            {readOnly ? null : (
              <ActionForm action={setOrderStatus} className="contents">
                <input type="hidden" name="id" value={id} />
                <AutoSubmitSelect name="status" defaultValue={o.status} aria-label="Status comandă" className="a-select w-auto min-w-[170px]">
                  {Object.entries(ORDER_STATUS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </AutoSubmitSelect>
              </ActionForm>
            )}
            <Link href={`/admin/comenzi/noua?duplicate=${id}`} className="a-btn">
              <Copy size={15} /> Multiplicare
            </Link>
            <ActionButton action={createTransshipment} fields={{ id }} confirm="Generezi o comandă de transbordare cu aceeași marfă?" className="a-btn">
              <Repeat2 size={15} /> Generează transbordare
            </ActionButton>
            {readOnly ? null : (
              <>
                <Link href={`${base}/editare`} className="a-btn a-btn-primary">
                  <Pencil size={15} /> Editare
                </Link>
                <ActionButton action={archiveOrder} fields={{ id }} confirm="Arhivezi comanda? Nu va mai apărea în liste." className="a-btn a-btn-danger">
                  <Archive size={15} /> Arhivare
                </ActionButton>
              </>
            )}
          </>
        }
      />

      <LockNotice kind="order" rec={o} isOwner={user.isOwner} />

      <Panel
        title="Documente generate"
        subtitle="Se deschid într-o pagină de printare / salvare PDF."
        className="mb-6"
        actions={
          own ? null : (
            <a href={waHref} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm" title={digits ? `Trimite la ${contact?.name ?? d.vehicle.driverName ?? "contact"}` : "Alege contactul în WhatsApp"}>
              <MessageCircle size={14} /> Trimite pe WhatsApp
            </a>
          )
        }
      >
        <div className="flex flex-wrap gap-2">
          {own ? null : (
            <Link href={`${base}/print/transportator`} target="_blank" className="a-btn a-btn-sm">
              <Printer size={14} /> Comandă transportator
            </Link>
          )}
          <Link href={`${base}/print/client`} target="_blank" className="a-btn a-btn-sm">
            <Printer size={14} /> Confirmare client
          </Link>
          <Link href={`${base}/print/cmr`} target="_blank" className="a-btn a-btn-sm">
            <FileText size={14} /> CMR
          </Link>
          <Link href={`/admin/cmr/noua?orderId=${id}`} className="a-btn a-btn-sm a-btn-ghost">
            Salvează CMR ca document
          </Link>
        </div>
      </Panel>

      {active && (progress || suggestion || o.status !== "pending") ? <TripPanel progress={progress} lastPosition={d.lastPosition} suggestion={suggestion} demo={demo} /> : null}

      {mapMarkers.length ? (
        <Panel title="Traseu pe hartă" subtitle={geometry ? `Rută salvată: ${routeRec?.data.name}` : "Linie dreaptă între opriri (alege o rută în comandă pentru traseul real)."} className="mb-6">
          {pos?.real ? (
            <p className="mb-3 text-[0.8125rem] text-ink-2">
              Poziție reală, actualizată {fmtAgo(pos.at)}.
              {progress ? ` ${progress.pct}% parcurs · ~${Math.round(progress.remainingKm)} km rămași · ETA ${fmtEta(progress.etaMs)}.` : ""}
            </p>
          ) : null}
          <TmsMap markers={mapMarkers} polylines={mapLines} height={320} fitKey={id} ariaLabel="Traseul comenzii" />
        </Panel>
      ) : null}

      <Tabs
        active={tab}
        tabs={[
          { key: "info", label: "Informații comandă", href: tabHref("info") },
          { key: "stops", label: "Încărcări / Descărcări", href: tabHref("stops"), count: d.stops.length },
          { key: "invoices", label: "Facturi", href: tabHref("invoices"), count: invoices.length + carrierInvoices.length },
          { key: "docs", label: missing.length ? "Documente (lipsă)" : "Documente", href: tabHref("docs"), count: d.files?.length ?? 0 },
          { key: "history", label: "Istoric", href: tabHref("history") },
        ]}
      />

      {tab === "info" ? <InfoTab o={o} client={client ? { id: client.id, name: client.data.name } : null} carrier={carrier ? { id: carrier.id, name: carrier.data.name } : null} childOrders={children} quoteNumber={quote?.number} readOnly={readOnly} /> : null}
      {tab === "stops" ? <StopsTab o={o} customs={new Map(customs.map((c) => [c.id, c.data.name]))} readOnly={readOnly} /> : null}
      {tab === "invoices" ? <InvoicesTab o={o} invoices={invoices} carrierInvoices={carrierInvoices} /> : null}
      {tab === "docs" ? <DocsTab o={o} readOnly={readOnly} /> : null}
      {tab === "history" ? <HistoryTab o={o} events={events} /> : null}
    </>
  );
}
