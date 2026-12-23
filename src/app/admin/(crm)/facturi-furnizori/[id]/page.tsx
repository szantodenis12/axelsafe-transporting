import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { DataTable, DescList, EventLog, PageHeader, Panel, StatRow, StatusBadge } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney, fmtNum } from "@/lib/tms/format";
import { round2, today, type VehicleData, type VendorInvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { FilePanel, PayForm, PaymentsPanel } from "../../facturi/payable";
import { archiveVendorInvoice, deleteVendorPayment, payVendorInvoice, uploadVendorFile } from "../actions";

export const metadata: Metadata = { title: "Factură furnizor" };

export default async function VendorInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await tms();
  const rec = await store.get<VendorInvoiceData>(id);
  if (!rec || rec.kind !== "vendor_invoice") notFound();
  const d = rec.data;
  const readOnly = !canModify(user, "vendor_invoice", rec);
  const [events, vehicle] = await Promise.all([store.events(id), d.vehicleId ? store.get<VehicleData>(d.vehicleId) : Promise.resolve(null)]);
  const remaining = round2(d.totals.total - d.paid);
  const late = remaining > 0.005 && d.dueDate < today();
  const fx = d.currency === "RON" ? 1 : (d.exchangeRate ?? 0);
  return (
    <>
      <PageHeader
        title={d.invoiceNumber}
        badge={<StatusBadge kind="vendor_invoice" status={rec.status} />}
        subtitle={`${d.partnerName ?? ""} · ${d.category}`}
        crumbs={[{ href: "/admin/facturi-furnizori", label: "Facturi furnizori" }, { label: d.invoiceNumber }]}
        actions={
          <>
            {readOnly ? null : <Link href={`/admin/facturi-furnizori/${id}/editare`} className="a-btn"><Pencil size={15} /> Editare</Link>}
            {d.paid <= 0 && !readOnly ? <ActionButton action={archiveVendorInvoice} fields={{ id }} confirm="Ștergi factura?" className="a-btn a-btn-danger"><Trash2 size={15} /> Șterge</ActionButton> : null}
          </>
        }
      />
      <LockNotice kind="vendor_invoice" rec={rec} isOwner={user.isOwner} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Panel title="Informații factură">
            <DescList
              items={[
                { label: "Furnizor", value: <Link className="underline" href={`/admin/furnizori/${d.partnerId}`}>{d.partnerName}</Link> },
                { label: "Număr factură", value: d.invoiceNumber },
                { label: "Categorie", value: d.category },
                { label: "Tip cheltuială", value: d.expenseType === "direct" ? "Directă" : "Indirectă" },
                { label: "Vehicul", value: vehicle ? `${vehicle.data.plate} · ${vehicle.data.make}` : undefined },
                { label: "Dată emitere", value: fmtDate(d.issueDate) },
                { label: "Dată scadență", value: <span style={late ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>{fmtDate(d.dueDate)}{late ? " · restantă" : ""}</span> },
                { label: "Monedă", value: d.currency === "RON" ? "RON" : `${d.currency} (curs ${fmtNum(d.exchangeRate, 4)})` },
                { label: "Descriere", value: d.description, wide: true },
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
              <StatRow label="Total fără TVA" value={fmtMoney(d.totals.net, d.currency)} />
              <StatRow label="TVA" value={fmtMoney(d.totals.vat, d.currency)} />
              <StatRow strong label="Total de plată" value={fmtMoney(d.totals.total, d.currency)} />
              {d.currency !== "RON" && fx > 0 ? <StatRow label={`Echivalent RON (curs ${fmtNum(fx, 4)})`} value={fmtMoney(round2(d.totals.total * fx), "RON")} /> : null}
              <StatRow strong label="Rest de plată" value={fmtMoney(remaining, d.currency)} />
            </div>
          </Panel>
          <PaymentsPanel id={id} d={d} deleteAction={deleteVendorPayment} readOnly={readOnly} />
        </div>
        <div className="min-w-0 space-y-6">
          {remaining > 0.005 && !readOnly ? (
            <Panel title="Plătește cheltuiala">
              <PayForm id={id} d={d} action={payVendorInvoice} />
            </Panel>
          ) : null}
          <FilePanel id={id} file={d.file} action={uploadVendorFile} title="Factura (document)" readOnly={readOnly} />
          <Panel title="Istoric">
            <EventLog events={events} fieldLabels={{ status: "Status", paid: "Plătit", payments: "Plăți", lines: "Rânduri", totals: "Totaluri", file: "Document" }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
