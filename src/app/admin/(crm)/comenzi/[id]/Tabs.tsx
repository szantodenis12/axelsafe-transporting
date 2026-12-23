import Link from "next/link";
import QRCode from "qrcode";
import { Check, FileText, Plus, Trash2, Undo2 } from "lucide-react";
import { Badge, DataTable, DescList, EmptyState, EventLog, Money, Notice, Panel, StatRow, StatusBadge, Field, SelectOptions, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, CopyText, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { uploadUrl } from "@/lib/tms/upload-link";
import { fmtDate, fmtDateTime, fmtMoney } from "@/lib/tms/format";
import {
  CURRENCIES,
  ORDER_DOC_TYPES,
  PAY_BY,
  PAYMENT_TERMS_MODE,
  RATE_MODES,
  TRANSPORT_TYPES,
  orderMargin,
  today,
  type CarrierInvoiceData,
  type ExtraCost,
  type InvoiceData,
  type OrderData,
  type OrderFile,
} from "@/lib/tms/kinds";
import type { TmsEvent, TmsRecord } from "@/lib/tms/types";
import { addExtraCost, addOrderNote, deleteOrderDoc, removeExtraCost, saveTrip, toggleStopDone, uploadOrderDoc } from "../actions";
import { cargoLine, stopAddress, stopWhen } from "../_components/texts";
import { missingDocs } from "../_components/status";
import { isoToLocalInput } from "../_components/time";

type Order = TmsRecord<OrderData>;
export type PartnerLite = { id: string; name: string } | null;

const link = (href: string, label: string) => (
  <Link href={href} className="row-link">
    {label}
  </Link>
);

function PartyPanel({ title, terms, partner, partnerHref, extra, side }: { title: string; terms: OrderData["client"]; partner: PartnerLite; partnerHref: string; extra: ExtraCost[]; side: "client" | "carrier" }) {
  const own = extra.filter((c) => c.side === side && c.currency === terms.currency).reduce((s, c) => s + c.amount, 0);
  return (
    <Panel title={title}>
      <DescList
        items={[
          { label: side === "client" ? "Client" : "Transportator", value: partner ? link(partnerHref, partner.name) : undefined },
          { label: "Contact", value: terms.contactName },
          { label: "Tip tarif", value: RATE_MODES[terms.rateMode] },
          { label: side === "client" ? "Venit" : "Cost", value: terms.price != null ? <Money value={terms.price} currency={terms.currency} /> : undefined },
          { label: "Costuri adiționale", value: own ? <Money value={own} currency={terms.currency} /> : undefined },
          { label: "Cotă TVA", value: `${terms.vatRate}%` },
          { label: "Termen plată", value: `${terms.paymentTermDays} zile` },
          { label: "Mod de plată", value: terms.paymentMode ? PAYMENT_TERMS_MODE[terms.paymentMode] : undefined, wide: true },
          { label: "Plată prin", value: terms.payBy ? PAY_BY[terms.payBy] : undefined },
          { label: "Informații preț", value: terms.priceInfo, wide: true },
          { label: "Informații adiționale", value: terms.extraInfo, wide: true },
        ]}
      />
    </Panel>
  );
}

export function InfoTab({ o, client, carrier, childOrders, quoteNumber, readOnly = false }: { o: Order; client: PartnerLite; carrier: PartnerLite; childOrders: Order[]; quoteNumber?: string; readOnly?: boolean }) {
  const d = o.data;
  const m = orderMargin(d);
  const own = d.transportType === "road_own_fleet";
  const extra = d.extraCosts ?? [];
  const baseCostCols: Column<ExtraCost>[] = [
    { key: "date", label: "Dată", render: (c) => fmtDate(c.date) },
    { key: "side", label: "Pentru", render: (c) => <Badge tone={c.side === "client" ? "blue" : "violet"}>{c.side === "client" ? "Client" : "Transportator"}</Badge> },
    { key: "cat", label: "Categorie", render: (c) => c.category },
    { key: "note", label: "Observații", hideBelow: "md", render: (c) => <span className="muted">{c.note ?? "—"}</span> },
    { key: "amt", label: "Sumă", num: true, render: (c) => <Money value={c.amount} currency={c.currency} /> },
    { key: "vat", label: "TVA", num: true, render: (c) => `${c.vatRate}%` },
    {
      key: "x",
      label: "",
      render: (c) => (
        <ActionButton action={removeExtraCost} fields={{ id: o.id, costId: c.id }} confirm="Ștergi acest cost?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon text-ink-3">
          <Trash2 size={14} aria-label="Șterge costul" />
        </ActionButton>
      ),
    },
  ];
  const costCols = readOnly ? baseCostCols.filter((c) => c.key !== "x") : baseCostCols;
  return (
    <div className="space-y-6">
      <Panel title="Informații generale">
        <DescList
          items={[
            { label: "Dată", value: fmtDate(d.date) },
            { label: "Serie / Număr", value: o.number },
            { label: "Status", value: <StatusBadge kind="order" status={o.status} /> },
            { label: "Tip transport", value: TRANSPORT_TYPES[d.transportType] },
            { label: "Referință / Nr. comandă client", value: d.clientRef },
            { label: "Forwarder", value: d.forwarderName },
            { label: "Rută", value: d.route?.from ? `${d.route.from} → ${d.route.to}` : undefined },
            { label: "Cotație", value: d.quoteId ? link(`/admin/cotatii/${d.quoteId}`, quoteNumber ?? "Vezi cotația") : undefined },
            { label: "Comandă mamă (transbordare)", value: d.parentOrderId ? link(`/admin/comenzi/${d.parentOrderId}`, "Vezi comanda") : undefined },
            { label: "Note", value: d.notes, wide: true },
          ]}
        />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <PartyPanel title="Informații client" terms={d.client} partner={client} partnerHref={`/admin/clienti/${d.clientId}`} extra={extra} side="client" />
          <Panel title="Marjă">
            {m ? (
              <>
                <StatRow label="Venit (cu costuri adiționale)" value={fmtMoney(m.revenue, m.currency)} />
                <StatRow label="Cost" value={own ? "Flotă proprie" : fmtMoney(m.cost, m.currency)} />
                <StatRow label="Marjă profit" value={<span style={{ color: m.margin < 0 ? "var(--tone-red-fg)" : "var(--tone-green-fg)" }}>{fmtMoney(m.margin, m.currency)}</span>} strong />
                <StatRow label="Profit (%)" value={`${String(m.percent).replace(".", ",")} %`} strong />
              </>
            ) : (
              <p className="text-[0.875rem] text-ink-3">Monedele client / transportator diferă, marja nu se calculează automat.</p>
            )}
          </Panel>
        </div>
        {own ? (
          <Panel title="Informații transportator">
            <p className="text-[0.875rem] text-ink-3">Transport pe flotă proprie: nu există transportator.</p>
          </Panel>
        ) : (
          <PartyPanel title="Informații transportator" terms={d.carrier} partner={carrier} partnerHref={`/admin/transportatori/${d.carrierId}`} extra={extra} side="carrier" />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Informații vehicul">
          <DescList
            items={[
              { label: "Tip camion", value: d.vehicle.truckType },
              { label: "Număr înmatriculare", value: d.vehicle.plate },
              { label: "Număr remorcă", value: d.vehicle.trailerPlate },
              { label: "Nume șofer", value: d.vehicle.driverName },
              { label: "Telefon șofer", value: d.vehicle.driverPhone ? <a href={`tel:${d.vehicle.driverPhone.replace(/[^+\d]/g, "")}`} className="row-link">{d.vehicle.driverPhone}</a> : undefined },
              { label: "Note personale", value: d.vehicle.notes, wide: true },
            ]}
          />
        </Panel>
        <Panel title="Timpii cursei" subtitle="Ora României.">
          <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
          <ActionForm action={saveTrip} className="grid grid-cols-6 gap-3">
            <input type="hidden" name="id" value={o.id} />
            <Field label="Start cursă" name="startAt" className="col-span-6 sm:col-span-2">
              <input id="startAt" name="startAt" type="datetime-local" defaultValue={isoToLocalInput(d.trip?.startAt)} className="a-input" />
            </Field>
            <Field label="Ajuns la încărcare" name="arrivedLoadingAt" className="col-span-6 sm:col-span-2">
              <input id="arrivedLoadingAt" name="arrivedLoadingAt" type="datetime-local" defaultValue={isoToLocalInput(d.trip?.arrivedLoadingAt)} className="a-input" />
            </Field>
            <Field label="Final cursă" name="endAt" className="col-span-6 sm:col-span-2">
              <input id="endAt" name="endAt" type="datetime-local" defaultValue={isoToLocalInput(d.trip?.endAt)} className="a-input" />
            </Field>
            <Field label="Km total" name="kmTotal" className="col-span-2">
              <input id="kmTotal" name="kmTotal" defaultValue={d.trip?.kmTotal} className="a-input" inputMode="numeric" />
            </Field>
            <Field label="Km gol" name="kmEmpty" className="col-span-2">
              <input id="kmEmpty" name="kmEmpty" defaultValue={d.trip?.kmEmpty} className="a-input" inputMode="numeric" />
            </Field>
            <Field label="Km încărcat" name="kmLoaded" className="col-span-2">
              <input id="kmLoaded" name="kmLoaded" defaultValue={d.trip?.kmLoaded} className="a-input" inputMode="numeric" />
            </Field>
            <div className="col-span-6 flex justify-end">
              <SubmitButton className="a-btn a-btn-sm a-btn-primary">Salvează</SubmitButton>
            </div>
          </ActionForm>
          </fieldset>
        </Panel>
      </div>

      <Panel title="Informații marfă">
        {d.cargo.length ? (
          <ul className="space-y-2 text-[0.875rem]">
            {d.cargo.map((c, i) => (
              <li key={i} className="flex gap-3">
                <span className="a-label shrink-0">#{i + 1}</span>
                <span>
                  {cargoLine(c) || "—"}
                  {c.reference ? <span className="text-ink-3"> · {c.reference}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-ink-3">Nicio marfă completată.</p>
        )}
      </Panel>

      <Panel title="Costuri adiționale" flush>
        <DataTable columns={costCols} rows={extra} rowKey={(c) => c.id} empty={<p className="px-1 text-[0.875rem] text-ink-3">Nu există costuri adiționale.</p>} />
        {readOnly ? null : <div className="border-t border-line p-5">
          <ActionForm action={addExtraCost} resetOnSuccess className="grid grid-cols-12 items-end gap-3">
            <input type="hidden" name="id" value={o.id} />
            <Field label="Dată" name="cost-date" required className="col-span-6 md:col-span-2">
              <input id="cost-date" name="date" type="date" defaultValue={today()} className="a-input" />
              <FieldError name="date" />
            </Field>
            <Field label="Pentru" name="cost-side" className="col-span-6 md:col-span-2">
              <select id="cost-side" name="side" className="a-select">
                <option value="client">Client</option>
                <option value="carrier">Transportator</option>
              </select>
            </Field>
            <Field label="Categorie" name="cost-category" className="col-span-6 md:col-span-2">
              <select id="cost-category" name="category" className="a-select">
                <SelectOptions options={["Dislocare", "Taxe de drum", "Staționare", "Altele"]} />
              </select>
            </Field>
            <Field label="Suma" name="cost-amount" required className="col-span-6 md:col-span-2">
              <input id="cost-amount" name="amount" className="a-input" inputMode="decimal" />
              <FieldError name="amount" />
            </Field>
            <Field label="TVA %" name="cost-vat" className="col-span-3 md:col-span-1">
              <input id="cost-vat" name="vatRate" defaultValue={d.client.vatRate} className="a-input" inputMode="decimal" />
            </Field>
            <Field label="Monedă" name="cost-currency" className="col-span-3 md:col-span-1">
              <select id="cost-currency" name="currency" defaultValue={d.client.currency} className="a-select">
                <SelectOptions options={CURRENCIES} />
              </select>
            </Field>
            <div className="col-span-12 md:col-span-2">
              <SubmitButton className="a-btn a-btn-primary w-full">
                <Plus size={14} /> Adaugă
              </SubmitButton>
            </div>
          </ActionForm>
        </div>}
      </Panel>

      {childOrders.length ? (
        <Panel title="Informații transbordări">
          <ul className="space-y-1.5 text-[0.875rem]">
            {childOrders.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                {link(`/admin/comenzi/${c.id}`, c.number ?? "Comandă")} <StatusBadge kind="order" status={c.status} />
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </div>
  );
}

export function StopsTab({ o, customs, readOnly = false }: { o: Order; customs: Map<string, string>; readOnly?: boolean }) {
  const stops = o.data.stops.map((s, i) => ({ s, i }));
  if (!stops.length) return <EmptyState title="Nicio locație" />;
  return (
    <div className="space-y-4">
      {(["load", "unload"] as const).map((kind) => (
        <Panel key={kind} title={kind === "load" ? "Încărcări" : "Descărcări"}>
          <ol className="space-y-4">
            {stops.filter((x) => x.s.kind === kind).map(({ s, i }, n) => (
              <li key={i} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 text-[0.875rem]">
                  <p className="font-medium text-ink">
                    #{n + 1} · {s.company || s.city} {s.doneAt ? <Badge tone="green">Efectuat {fmtDateTime(s.doneAt)}</Badge> : <Badge tone="amber">În așteptare</Badge>}
                  </p>
                  <p className="mt-1 text-ink-2">{stopAddress(s)}</p>
                  {stopWhen(s) ? <p className="tabular mt-1 text-ink-2">{stopWhen(s)}</p> : null}
                  {s.reference ? <p className="mt-1 text-ink-3">Referință: {s.reference}</p> : null}
                  {s.contact ? <p className="text-ink-3">Contact: {s.contact}</p> : null}
                  {s.customsId ? <p className="text-ink-3">Punct vamal: {customs.get(s.customsId) ?? "—"}</p> : null}
                  {s.notes ? <p className="mt-1 text-ink-3">{s.notes}</p> : null}
                </div>
                {readOnly ? null : (
                  <ActionButton action={toggleStopDone} fields={{ id: o.id, index: String(i) }} className={s.doneAt ? "a-btn a-btn-sm a-btn-ghost" : "a-btn a-btn-sm"}>
                    {s.doneAt ? <Undo2 size={14} /> : <Check size={14} />} {s.doneAt ? "Anulează efectuat" : "Marchează efectuat"}
                  </ActionButton>
                )}
              </li>
            ))}
          </ol>
        </Panel>
      ))}
    </div>
  );
}

export function InvoicesTab({ o, invoices, carrierInvoices }: { o: Order; invoices: TmsRecord<InvoiceData>[]; carrierInvoices: TmsRecord<CarrierInvoiceData>[] }) {
  const own = o.data.transportType === "road_own_fleet";
  return (
    <div className="space-y-6">
      <Panel
        title="Facturi client"
        actions={
          <Link href={`/admin/facturi/noua?orderId=${o.id}`} className="a-btn a-btn-sm a-btn-primary">
            <Plus size={14} /> Adaugă factură
          </Link>
        }
        flush
      >
        <DataTable
          columns={[
            { key: "n", label: "Număr", render: (r: TmsRecord<InvoiceData>) => link(`/admin/facturi/${r.id}`, r.number ?? "Factură") },
            { key: "d", label: "Emisă", render: (r) => fmtDate(r.data.issueDate) },
            { key: "due", label: "Scadență", render: (r) => fmtDate(r.data.dueDate) },
            { key: "t", label: "Total", num: true, render: (r) => <Money value={r.data.totals?.total} currency={r.data.currency} /> },
            { key: "s", label: "Status", render: (r) => <StatusBadge kind="invoice" status={r.status} /> },
          ]}
          rows={invoices}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={FileText} title="Nicio factură emisă" text="Emite factura clientului direct din comandă." />}
        />
      </Panel>
      {own ? null : (
        <Panel
          title="Facturi transportator"
          actions={
            <Link href={`/admin/facturi-transportatori/noua?orderId=${o.id}`} className="a-btn a-btn-sm">
              <Plus size={14} /> Adaugă factură transportator
            </Link>
          }
          flush
        >
          <DataTable
            columns={[
              { key: "n", label: "Număr", render: (r: TmsRecord<CarrierInvoiceData>) => link(`/admin/facturi-transportatori/${r.id}`, r.data.invoiceNumber || r.number || "Factură") },
              { key: "d", label: "Emisă", render: (r) => fmtDate(r.data.issueDate) },
              { key: "due", label: "Scadență", render: (r) => fmtDate(r.data.dueDate) },
              { key: "t", label: "Total", num: true, render: (r) => <Money value={r.data.totals?.total} currency={r.data.currency} /> },
              { key: "s", label: "Status", render: (r) => <StatusBadge kind="carrier_invoice" status={r.status} /> },
            ]}
            rows={carrierInvoices}
            rowKey={(r) => r.id}
            empty={<EmptyState icon={FileText} title="Nicio factură de la transportator" />}
          />
        </Panel>
      )}
    </div>
  );
}

async function CarrierLinkPanel({ o }: { o: Order }) {
  const url = uploadUrl(o.id);
  const svg = await QRCode.toString(url, { type: "svg", margin: 0 });
  const wa = `https://wa.me/?text=${encodeURIComponent(`Bună ziua! Vă rugăm să încărcați documentele pentru comanda ${o.number ?? ""} aici: ${url}`)}`;
  return (
    <Panel title="Link pentru transportator (QR)">
      <div className="flex flex-wrap items-start gap-4">
        <div role="img" aria-label="Cod QR pentru încărcarea documentelor" className="h-28 w-28 shrink-0 rounded-lg bg-white p-2 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="min-w-0 flex-1 space-y-3">
          <p className="break-all font-mono text-[0.75rem] text-ink-3">{url}</p>
          <div className="flex flex-wrap gap-2">
            <CopyText text={url} />
            <a href={wa} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm">
              Trimite pe WhatsApp
            </a>
          </div>
          <p className="text-[0.8125rem] text-ink-3">Documentele încărcate apar automat aici.</p>
        </div>
      </div>
    </Panel>
  );
}

export function DocsTab({ o, readOnly = false }: { o: Order; readOnly?: boolean }) {
  const files = o.data.files ?? [];
  const missing = missingDocs(o.data);
  const baseCols: Column<OrderFile>[] = [
    { key: "t", label: "Tip", render: (f) => <Badge tone="blue">{ORDER_DOC_TYPES[f.docType]}</Badge> },
    { key: "n", label: "Fișier", render: (f) => <a href={`/admin/fisiere?path=${encodeURIComponent(f.path)}`} target="_blank" rel="noopener noreferrer" className="row-link break-all">{f.name}</a> },
    { key: "d", label: "Încărcat", hideBelow: "sm", render: (f) => <span className="muted">{fmtDateTime(f.uploadedAt)}{f.uploadedBy ? ` · ${f.uploadedBy}` : ""}</span> },
    {
      key: "x",
      label: "",
      render: (f) => (
        <ActionButton action={deleteOrderDoc} fields={{ id: o.id, path: f.path }} confirm={`Ștergi ${f.name}?`} className="a-btn a-btn-sm a-btn-ghost a-btn-icon text-ink-3">
          <Trash2 size={14} aria-label="Șterge documentul" />
        </ActionButton>
      ),
    },
  ];
  const cols = readOnly ? baseCols.filter((c) => c.key !== "x") : baseCols;
  return (
    <div className="space-y-6">
      {missing.length ? (
        <Notice tone="amber" title="Documente lipsă">
          {missing.map((k) => ORDER_DOC_TYPES[k]).join(" · ")}
        </Notice>
      ) : (
        <Notice tone="green" title="Toate documentele cheie sunt încărcate." />
      )}
      <CarrierLinkPanel o={o} />
      {readOnly ? null : <Panel title="Încarcă document">
        <ActionForm action={uploadOrderDoc} resetOnSuccess className="grid grid-cols-12 items-end gap-3">
          <input type="hidden" name="id" value={o.id} />
          <Field label="Tip document" name="docType" required className="col-span-12 md:col-span-4">
            <select id="docType" name="docType" defaultValue={missing[0] ?? "other"} className="a-select">
              <SelectOptions options={ORDER_DOC_TYPES} />
            </select>
            <FieldError name="docType" />
          </Field>
          <Field label="Fișier (pdf, jpg, png, webp, heic, xml — max 20 MB)" name="file" required className="col-span-12 md:col-span-6">
            <input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xml" className="a-input" />
            <FieldError name="file" />
          </Field>
          <div className="col-span-12 md:col-span-2">
            <SubmitButton className="a-btn a-btn-primary w-full">Încarcă</SubmitButton>
          </div>
        </ActionForm>
      </Panel>}
      <Panel title="Documente comandă" flush>
        <DataTable columns={cols} rows={files} rowKey={(f) => f.path} empty={<EmptyState icon={FileText} title="Niciun document încărcat" />} />
      </Panel>
    </div>
  );
}

export function HistoryTab({ o, events }: { o: Order; events: TmsEvent[] }) {
  return (
    <div className="space-y-6">
      <Panel title="Adaugă notă">
        <ActionForm action={addOrderNote} resetOnSuccess className="space-y-3">
          <input type="hidden" name="id" value={o.id} />
          <textarea name="note" aria-label="Notă" className="a-textarea" rows={2} placeholder="Scrie o notă despre comandă…" />
          <FieldError name="note" />
          <div className="flex justify-end">
            <SubmitButton className="a-btn a-btn-primary a-btn-sm">Adaugă nota</SubmitButton>
          </div>
        </ActionForm>
      </Panel>
      <Panel title="Istoric">
        <EventLog events={events} fieldLabels={{ client: "Client", carrier: "Transportator", stops: "Locații", cargo: "Marfă", vehicle: "Vehicul", extraCosts: "Costuri adiționale", files: "Documente", trip: "Timpii cursei", route: "Rută", date: "Dată", clientRef: "Referință", notes: "Note", transportType: "Tip transport" }} />
      </Panel>
    </div>
  );
}
