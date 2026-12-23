import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { DataTable, DescList, EventLog, PageHeader, Panel, StatRow, StatusBadge } from "@/components/admin/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney, fmtNum } from "@/lib/tms/format";
import { CARRIER_INVOICE_STATUS, INVOICE_DOC_TYPES, PAYMENT_METHODS, round2, today, type CarrierData, type CarrierInvoiceData, type OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { FilePanel, PayForm, PaymentsPanel } from "../../facturi/payable";
import { archiveCarrierInvoice, deleteCarrierPayment, payCarrierInvoice, setCarrierStatus, uploadCarrierFile } from "../actions";

export const metadata: Metadata = { title: "Factură transportator" };

export default async function CarrierInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await tms();
  const rec = await store.get<CarrierInvoiceData>(id);
  if (!rec || rec.kind !== "carrier_invoice") notFound();
  const d = rec.data;
  const readOnly = !canModify(user, "carrier_invoice", rec);
  const [carrier, events, orders] = await Promise.all([store.get<CarrierData>(d.partnerId), store.events(id), d.orderIds.length ? store.getMany<OrderData>(d.orderIds) : Promise.resolve([])]);
  const remaining = round2(d.totals.total - d.paid);
  const late = remaining > 0.005 && d.dueDate < today();
  const fx = d.currency === "RON" ? 1 : (d.exchangeRate ?? 0);
  const payable = { ...d, partnerName: d.partnerName };
  return (
    <>
      <PageHeader
        title={`${d.invoiceNumber}`}
        badge={<StatusBadge kind="carrier_invoice" status={rec.status} />}
        subtitle={`${INVOICE_DOC_TYPES[d.docType]} · ${d.partnerName ?? ""}`}
        crumbs={[{ href: "/admin/facturi-transportatori", label: "Facturi transportatori" }, { label: d.invoiceNumber }]}
        actions={
          <>
            {readOnly ? null : <Link href={`/admin/facturi-transportatori/${id}/editare`} className="a-btn"><Pencil size={15} /> Editare</Link>}
            {d.paid <= 0 && !readOnly ? (
              <ActionButton action={archiveCarrierInvoice} fields={{ id }} confirm="Ștergi factura?" className="a-btn a-btn-danger"><Trash2 size={15} /> Șterge</ActionButton>
            ) : null}
          </>
        }
      />
      <LockNotice kind="carrier_invoice" rec={rec} isOwner={user.isOwner} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Panel title="Informații factură">
            <DescList
              items={[
                { label: "Transportator", value: carrier ? <Link className="underline" href={`/admin/transportatori/${carrier.id}`}>{d.partnerName}</Link> : d.partnerName },
                { label: "Serie / număr", value: d.invoiceNumber },
                { label: "Status", value: <StatusBadge kind="carrier_invoice" status={rec.status} /> },
                { label: "Tip document", value: INVOICE_DOC_TYPES[d.docType] },
                { label: "Dată emitere", value: fmtDate(d.issueDate) },
                { label: "Dată primire", value: fmtDate(d.receivedDate) },
                { label: "Dată scadență", value: <span style={late ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>{fmtDate(d.dueDate)} ({d.dueDays} zile){late ? " · restantă" : ""}</span> },
                { label: "Modalitate de plată", value: PAYMENT_METHODS[d.paymentMethod] },
                { label: "Plată în EUR", value: d.payInEur ? "DA" : "NU" },
                { label: "Index ANAF", value: d.anafIndex },
                { label: "Monedă", value: d.currency === "RON" ? "RON" : `${d.currency} (curs ${fmtNum(d.exchangeRate, 4)})` },
                { label: "Comenzi", value: orders.length ? <span className="flex flex-wrap gap-x-3">{orders.map((o) => <Link key={o.id} href={`/admin/comenzi/${o.id}`} className="underline">{o.number}</Link>)}</span> : undefined },
                { label: "Note", value: d.notes, wide: true },
              ]}
            />
          </Panel>
          <Panel title="Rânduri" flush>
            <DataTable
              columns={[
                { key: "n", label: "Nr.", render: (l) => l.n },
                { key: "d", label: "Descriere", render: (l) => l.description },
                { key: "q", label: "Cant.", num: true, render: (l) => fmtNum(l.quantity, Number.isInteger(l.quantity) ? 0 : 2) },
                { key: "p", label: "Preț", num: true, render: (l) => fmtNum(l.price) },
                { key: "v", label: "TVA", num: true, hideBelow: "sm", render: (l) => `${l.vatRate}%` },
                { key: "t", label: "Total", num: true, render: (l) => fmtNum(round2(l.quantity * l.price)) },
              ]}
              rows={d.lines.map((l, i) => ({ ...l, n: i + 1 }))}
              rowKey={(l) => String(l.n)}
            />
            <div className="ml-auto max-w-sm p-5">
              {d.discount ? <StatRow label="Discount" value={d.discount.mode === "percent" ? `${fmtNum(d.discount.value)}%` : fmtMoney(d.discount.value, d.currency)} /> : null}
              <StatRow label="Total fără TVA" value={fmtMoney(d.totals.net, d.currency)} />
              <StatRow label="TVA" value={fmtMoney(d.totals.vat, d.currency)} />
              <StatRow strong label="Total de plată" value={fmtMoney(d.totals.total, d.currency)} />
              {d.currency !== "RON" && fx > 0 ? <StatRow label={`Echivalent RON (curs ${fmtNum(fx, 4)})`} value={fmtMoney(round2(d.totals.total * fx), "RON")} /> : null}
              <StatRow strong label="Rest de plată" value={fmtMoney(remaining, d.currency)} />
            </div>
          </Panel>
          <PaymentsPanel id={id} d={{ ...payable, partnerId: d.partnerId }} deleteAction={deleteCarrierPayment} readOnly={readOnly} />
        </div>
        <div className="min-w-0 space-y-6">
          {remaining > 0.005 && !readOnly ? (
            <Panel title="Plătește factura">
              <PayForm id={id} d={{ ...payable }} action={payCarrierInvoice} />
            </Panel>
          ) : null}
          {d.paid <= 0 && !readOnly ? (
            <Panel title="Status plată" subtitle="Plata e condiționată de primirea CMR / documentelor originale.">
              <ActionForm action={setCarrierStatus} className="flex items-end gap-2">
                <input type="hidden" name="id" value={id} />
                <div className="flex-1">
                  <label className="a-field-label" htmlFor="status">Status</label>
                  <select id="status" name="status" defaultValue={rec.status} className="a-select">
                    {(["unpaid", "docs_pending", "blocked"] as const).map((k) => <option key={k} value={k}>{CARRIER_INVOICE_STATUS[k]}</option>)}
                  </select>
                </div>
                <SubmitButton>Salvează</SubmitButton>
              </ActionForm>
            </Panel>
          ) : null}
          <FilePanel id={id} file={d.file} action={uploadCarrierFile} title="Factura primită (PDF / XML)" readOnly={readOnly} />
          <Panel title="Istoric">
            <EventLog events={events} fieldLabels={{ status: "Status", paid: "Plătit", payments: "Plăți", lines: "Rânduri", totals: "Totaluri", file: "Document" }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
