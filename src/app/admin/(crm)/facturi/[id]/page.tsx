import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Ban, Copy, FileCode2, Pencil, Printer, Undo2 } from "lucide-react";
import { DataTable, DescList, EventLog, PageHeader, Panel, StatRow, StatusBadge, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate, fmtDateTime, fmtMoney, fmtNum } from "@/lib/tms/format";
import { EFACTURA_STATUS, INVOICE_DOC_TYPES, PAYMENT_METHODS, round2, vatOf, today, type ClientData, type InvoiceData, type InvoiceLine, type OrderData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { canModify } from "@/lib/tms/lock";
import { LockNotice } from "@/components/admin/LockNotice";
import { addInvoicePayment, cancelInvoice, deleteInvoicePayment, setAwb, setEfactura, setSentDate, stornoInvoice } from "../actions";
import { VAT_NOTE, dueAfterSend } from "../shared";
import { InvoiceEfacturaButtons } from "../../e-factura/panel";

export const metadata: Metadata = { title: "Factură" };

function Op({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="rounded-xl border border-line">
      <summary className="cursor-pointer select-none px-4 py-3 text-[0.9375rem] font-medium text-ink">{title}</summary>
      <div className="space-y-3 border-t border-line p-4">{children}</div>
    </details>
  );
}

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store, user } = await tms();
  const rec = await store.get<InvoiceData>(id);
  if (!rec || rec.kind !== "invoice") notFound();
  const d = rec.data;
  const readOnly = !canModify(user, "invoice", rec);
  const [client, events, orders, original] = await Promise.all([
    store.get<ClientData>(d.partnerId),
    store.events(id),
    d.orderIds.length ? store.getMany<OrderData>(d.orderIds) : Promise.resolve([]),
    d.stornoOf ? store.get<InvoiceData>(d.stornoOf) : Promise.resolve(null),
  ]);
  const t = today();
  const cancelled = rec.status === "cancelled";
  const isProforma = d.docType === "proforma";
  const remaining = round2(d.totals.total - d.paid);
  const canEdit = d.paid <= 0 && !cancelled && d.efactura !== "sent" && d.efactura !== "confirmed";
  const canStorno = !cancelled && d.docType !== "storno" && !isProforma;
  const fx = d.currency === "RON" ? 1 : (d.exchangeRate ?? 0);
  const due = dueAfterSend(d);
  const lateDays = !cancelled && !isProforma && remaining > 0.005 && due < t ? Math.round((Date.parse(`${t}T12:00:00Z`) - Date.parse(`${due}T12:00:00Z`)) / 86_400_000) : 0;
  const c = client?.data;

  const lineCols: Column<InvoiceLine & { n: number }>[] = [
    { key: "n", label: "Nr.", render: (l) => l.n },
    { key: "s", label: "Serviciu / descriere", render: (l) => <div><p className="font-medium text-ink">{l.service}</p>{l.description ? <p className="text-[0.8125rem] text-ink-3">{l.description}</p> : null}</div> },
    { key: "u", label: "U.M.", hideBelow: "sm", render: (l) => l.unit },
    { key: "q", label: "Cant.", num: true, render: (l) => fmtNum(l.quantity, Number.isInteger(l.quantity) ? 0 : 2) },
    { key: "p", label: "Preț", num: true, render: (l) => fmtNum(l.price) },
    { key: "v", label: "TVA", hideBelow: "md", render: (l) => (l.vatKey.startsWith("S") ? `${vatOf(l.vatKey).rate}%` : l.vatKey) },
    { key: "vv", label: "Val. TVA", num: true, hideBelow: "md", render: (l) => fmtNum(round2((round2(l.quantity * l.price) * vatOf(l.vatKey).rate) / 100)) },
    { key: "t", label: "Total", num: true, render: (l) => <span className="font-medium">{fmtNum(round2(l.quantity * l.price))}</span> },
  ];

  return (
    <>
      <PageHeader
        title={rec.number ?? "Factură"}
        badge={<StatusBadge kind="invoice" status={rec.status} />}
        subtitle={`${INVOICE_DOC_TYPES[d.docType]} · ${d.partnerName ?? ""}`}
        crumbs={[{ href: "/admin/facturi", label: "Facturi clienți" }, { label: rec.number ?? "Factură" }]}
        actions={
          <>
            {canEdit && !readOnly ? (
              <Link href={`/admin/facturi/${id}/editare`} className="a-btn"><Pencil size={15} /> Editare</Link>
            ) : null}
            <Link href={`/admin/facturi/noua?copyFrom=${id}`} className="a-btn"><Copy size={15} /> Multiplicare</Link>
            <Link href={`/admin/facturi/${id}/print`} className="a-btn"><Printer size={15} /> Printează</Link>
            {!isProforma ? (
              <a href={`/admin/facturi/${id}/xml`} className="a-btn"><FileCode2 size={15} /> XML e-Factura</a>
            ) : null}
            {canStorno && !readOnly ? (
              <ActionButton action={stornoInvoice} fields={{ id }} confirm="Creezi factura storno și anulezi factura originală?" className="a-btn">
                <Undo2 size={15} /> Stornează
              </ActionButton>
            ) : null}
            {!cancelled && d.paid <= 0 && !readOnly ? (
              <ActionButton action={cancelInvoice} fields={{ id }} confirm="Anulezi factura? Comenzile legate vor putea fi facturate din nou." className="a-btn a-btn-danger">
                <Ban size={15} /> Anulează factura
              </ActionButton>
            ) : null}
          </>
        }
      />

      <LockNotice kind="invoice" rec={rec} isOwner={user.isOwner} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Panel title="Client">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-[1rem] font-semibold text-ink">{c ? <Link href={`/admin/clienti/${client?.id}`} className="hover:underline">{c.name}</Link> : d.partnerName}</p>
                {c ? (
                  <p className="mt-1 text-[0.875rem] text-ink-2">
                    {[c.vatNumber && `CUI: ${c.vatNumber}`, c.regNumber && `Reg. Com.: ${c.regNumber}`].filter(Boolean).join(" · ")}
                    <br />
                    {[c.address.address, c.address.city, c.address.county, c.address.country].filter(Boolean).join(", ")}
                  </p>
                ) : null}
              </div>
              <p className="text-[0.875rem] text-ink-2">
                {c?.contacts[0]?.accountingEmail || c?.contacts[0]?.email || ""}
                {c?.contacts[0]?.phone ? <><br />{c.contacts[0].phone}</> : null}
              </p>
            </div>
          </Panel>

          <Panel title="Informații factură">
            {original ? <p className="mb-3 text-[0.875rem] text-ink-2">Storno la factura <Link className="underline" href={`/admin/facturi/${original.id}`}>{original.number}</Link>.</p> : null}
            <DescList
              items={[
                { label: "Tip document", value: INVOICE_DOC_TYPES[d.docType] },
                { label: "Serie / număr", value: rec.number },
                { label: "Status", value: <StatusBadge kind="invoice" status={rec.status} /> },
                { label: "Status e-Factura", value: <span className="inline-flex items-center gap-2"><StatusBadge kind="efactura" status={d.efactura} />{d.efacturaIndex ? <span className="tabular text-[0.8125rem] text-ink-3">index {d.efacturaIndex}</span> : null}</span> },
                { label: "Monedă", value: d.currency },
                { label: "Monedă contabilizare", value: `${d.accountingCurrency}${d.currency !== "RON" && d.exchangeRate ? ` (curs ${fmtNum(d.exchangeRate, 4)})` : ""}` },
                { label: "Cont contabil", value: d.account },
                { label: "Modalitate de plată", value: PAYMENT_METHODS[d.paymentMethod] },
                { label: "Dată emitere", value: fmtDate(d.issueDate) },
                { label: "Dată scadență", value: <span style={lateDays ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>{fmtDate(d.dueDate)}{lateDays && !d.sentDate ? ` (restantă ${lateDays} zile)` : ""}</span> },
                { label: "Dată expediere", value: d.sentDate ? fmtDate(d.sentDate) : undefined },
                { label: "Scadență după expediere", value: d.sentDate ? <span style={lateDays ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>{fmtDate(due)}{lateDays ? ` (restantă ${lateDays} zile)` : ""}</span> : undefined },
                { label: "AWB", value: d.awb },
                { label: "Comenzi", value: orders.length ? <span className="flex flex-wrap gap-x-3">{orders.map((o) => <Link key={o.id} href={`/admin/comenzi/${o.id}`} className="underline">{o.number}</Link>)}</span> : undefined },
                { label: "Ref. cumpărător (BT-10)", value: d.buyerRef },
                { label: "Ref. contract (BT-12)", value: d.contractRef },
                { label: "Nr. aviz (BT-16)", value: d.despatchRef },
                { label: "Întocmit de", value: d.issuedBy },
              ]}
            />
          </Panel>

          <Panel title="Rânduri" flush>
            <DataTable columns={lineCols} rows={d.lines.map((l, i) => ({ ...l, n: i + 1 }))} rowKey={(l) => String(l.n)} />
            <div className="grid gap-4 border-t border-line p-5 md:grid-cols-[1fr_minmax(0,320px)]">
              <div className="space-y-1 text-[0.8125rem] text-ink-3">
                {[...new Set(d.lines.map((l) => l.vatKey))].filter((k) => VAT_NOTE[k]).map((k) => <p key={k}>{VAT_NOTE[k]}</p>)}
                {d.notes ? <p className="whitespace-pre-line text-ink-2">{d.notes}</p> : null}
              </div>
              <div>
                {d.discount ? <StatRow label="Discount" value={d.discount.mode === "percent" ? `${fmtNum(d.discount.value)}%` : fmtMoney(d.discount.value, d.currency)} /> : null}
                <StatRow label="Total fără TVA" value={fmtMoney(d.totals.net, d.currency)} />
                <StatRow label="TVA" value={fmtMoney(d.totals.vat, d.currency)} />
                <StatRow strong label="Total de plată" value={fmtMoney(d.totals.total, d.currency)} />
                {d.currency !== "RON" && fx > 0 ? <StatRow label={`Echivalent RON (curs ${fmtNum(fx, 4)})`} value={fmtMoney(round2(d.totals.total * fx), "RON")} /> : null}
                {!cancelled && !isProforma ? <StatRow strong label="Rest de plată" value={fmtMoney(remaining, d.currency)} /> : null}
              </div>
            </div>
          </Panel>

          <Panel title="Încasări factură" flush={!!d.payments?.length}>
            {d.payments?.length ? (
              <DataTable
                columns={[
                  { key: "d", label: "Dată", render: (p) => fmtDate(p.date) },
                  { key: "a", label: "Sumă", num: true, render: (p) => fmtMoney(p.amount, d.currency) },
                  { key: "m", label: "Modalitate", hideBelow: "sm", render: (p) => PAYMENT_METHODS[p.method] },
                  { key: "r", label: "Chitanță", hideBelow: "md", render: (p) => p.receiptNumber ?? "—" },
                  { key: "n", label: "Note", hideBelow: "md", render: (p) => <span className="muted">{p.note ?? "—"}</span> },
                  ...(readOnly ? [] : [{ key: "x", label: "", render: (p: NonNullable<InvoiceData["payments"]>[number]) => <ActionButton action={deleteInvoicePayment} fields={{ id, paymentId: p.id }} confirm="Ștergi această încasare?" className="a-btn a-btn-sm a-btn-ghost text-ink-3">Șterge</ActionButton> }]),
                ]}
                rows={d.payments}
                rowKey={(p) => p.id}
              />
            ) : (
              <p className="text-[0.875rem] text-ink-3">Nicio încasare înregistrată.</p>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {!isProforma && !cancelled ? (
            <Panel title="e-Factura (ANAF SPV)" bodyClassName="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge kind="efactura" status={d.efactura} />
                {d.efacturaIndex ? <span className="tabular text-[0.8125rem] text-ink-3">index {d.efacturaIndex}</span> : null}
              </div>
              {d.efacturaSentAt ? <p className="text-[0.8125rem] text-ink-3">Trimisă în SPV: {fmtDateTime(d.efacturaSentAt)}{d.efacturaCheckedAt ? ` · verificată: ${fmtDateTime(d.efacturaCheckedAt)}` : ""}</p> : null}
              {d.efacturaErrors?.length ? (
                <div className="rounded-xl border px-3 py-2 text-[0.8125rem]" style={{ background: "var(--tone-red-bg)", color: "var(--tone-red-fg)", borderColor: "color-mix(in srgb, var(--tone-red-solid) 30%, transparent)" }}>
                  <p className="font-medium">Erori ANAF</p>
                  <ul className="mt-1 list-disc pl-4">{d.efacturaErrors.map((m, i) => <li key={i}>{m}</li>)}</ul>
                </div>
              ) : null}
              {d.efacturaValidation ? (
                d.efacturaValidation.ok ? (
                  <p className="text-[0.8125rem]" style={{ color: "var(--tone-green-fg)" }}>Validă la ANAF ({fmtDateTime(d.efacturaValidation.at)}).</p>
                ) : (
                  <div className="rounded-xl border px-3 py-2 text-[0.8125rem]" style={{ background: "var(--tone-amber-bg)", color: "var(--tone-amber-fg)", borderColor: "color-mix(in srgb, var(--tone-amber-solid) 30%, transparent)" }}>
                    <p className="font-medium">Validare ANAF: probleme găsite ({fmtDateTime(d.efacturaValidation.at)})</p>
                    <ul className="mt-1 list-disc pl-4">{d.efacturaValidation.messages.map((m, i) => <li key={i}>{m}</li>)}</ul>
                  </div>
                )
              ) : null}
              <InvoiceEfacturaButtons id={id} d={d} showXml={false} readOnly={readOnly} />
            </Panel>
          ) : null}
          {readOnly ? null : <Panel title="Operațiuni" bodyClassName="space-y-3">
            {!cancelled && !isProforma && remaining > 0.005 ? (
              <Op title="Încasează factura" open>
                <ActionForm action={addInvoicePayment} className="grid grid-cols-2 gap-3" resetOnSuccess>
                  <input type="hidden" name="id" value={id} />
                  <div>
                    <label className="a-field-label" htmlFor="pay-date">Dată</label>
                    <input id="pay-date" name="date" type="date" defaultValue={t} className="a-input" required />
                  </div>
                  <div>
                    <label className="a-field-label" htmlFor="pay-amount">Sumă ({d.currency})</label>
                    <input id="pay-amount" name="amount" inputMode="decimal" defaultValue={String(remaining).replace(".", ",")} className="a-input" required />
                  </div>
                  <div className="col-span-2">
                    <label className="a-field-label" htmlFor="pay-method">Modalitate</label>
                    <select id="pay-method" name="method" defaultValue={d.paymentMethod} className="a-select">
                      {Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className="a-field-label" htmlFor="pay-note">Note</label>
                    <input id="pay-note" name="note" className="a-input" />
                  </div>
                  <label className="col-span-2 inline-flex items-center gap-2 text-[0.875rem]">
                    <input type="checkbox" name="receipt" className="a-check" /> Emite chitanță (serie chitanțe)
                  </label>
                  <div className="col-span-2 flex justify-end"><SubmitButton>Înregistrează încasarea</SubmitButton></div>
                </ActionForm>
              </Op>
            ) : null}
            {!cancelled ? (
              <Op title={d.sentDate ? "Editare dată expediere" : "Adaugă dată expediere"}>
                <ActionForm action={setSentDate} className="space-y-3">
                  <input type="hidden" name="id" value={id} />
                  <div>
                    <label className="a-field-label" htmlFor="sentDate">Data expedierii facturii</label>
                    <input id="sentDate" name="sentDate" type="date" defaultValue={d.sentDate} className="a-input" />
                    <p className="a-field-hint">Scadența se recalculează de la data expedierii ({d.dueDays} zile){d.sentDate ? `: ${fmtDate(due)}` : ""}. Lasă gol pentru a șterge.</p>
                  </div>
                  <div className="flex justify-end"><SubmitButton>Salvează</SubmitButton></div>
                </ActionForm>
              </Op>
            ) : null}
            <Op title="AWB">
              <ActionForm action={setAwb} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <div>
                  <label className="a-field-label" htmlFor="awb">Număr AWB (colet / plic)</label>
                  <input id="awb" name="awb" defaultValue={d.awb} className="a-input" />
                </div>
                <div className="flex justify-end"><SubmitButton>Salvează</SubmitButton></div>
              </ActionForm>
            </Op>
            {!isProforma ? (
              <Op title="Status e-Factura">
                <ActionForm action={setEfactura} className="space-y-3">
                  <input type="hidden" name="id" value={id} />
                  <div>
                    <label className="a-field-label" htmlFor="efactura">Status</label>
                    <select id="efactura" name="efactura" defaultValue={d.efactura} className="a-select">
                      {Object.entries(EFACTURA_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="a-field-label" htmlFor="efacturaIndex">Index încărcare ANAF</label>
                    <input id="efacturaIndex" name="efacturaIndex" defaultValue={d.efacturaIndex} className="a-input" />
                  </div>
                  <p className="a-field-hint">Se schimbă automat când trimiți din panoul e-Factura. Folosește asta doar dacă ai încărcat factura manual în SPV.</p>
                  <div className="flex justify-end"><SubmitButton>Salvează</SubmitButton></div>
                </ActionForm>
              </Op>
            ) : null}
          </Panel>}
          <Panel title="Log-uri factură">
            <EventLog events={events} fieldLabels={{ status: "Status", paid: "Plătit", payments: "Încasări", sentDate: "Dată expediere", efactura: "e-Factura", lines: "Rânduri", totals: "Totaluri", awb: "AWB", notes: "Note" }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
