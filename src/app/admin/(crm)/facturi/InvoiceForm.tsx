"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, FormSection, Notice } from "@/components/admin/kit";
import { ActionForm, AddRowButton, FieldError, RemoveRowButton, SubmitButton, useRepeater } from "@/components/admin/kit/client";
import { parseNumber } from "@/lib/tms/forms";
import { fmtMoney } from "@/lib/tms/format";
import { COUNTRIES, INVOICE_DOC_TYPES, PAYMENT_METHODS, UNITS, VAT_CODES, invoiceTotals, round2, type BankAccount, type Currency, type InvoiceDocType, type VatKey } from "@/lib/tms/kinds";
import { saveInvoice } from "./actions";
import { CurrencyFx, DueFields } from "./fields";
import { VAT_NOTE, vatBreakdown, vatKeyForPartner, type InvoiceFormValues, type OrderOption } from "./shared";

export type SeriesOpt = { name: string; preview: string; isDefault: boolean };
export type FormCtx = {
  clients: { id: string; name: string; country: string; vatNumber: string; dueDays: number; currency: Currency }[];
  orders: OrderOption[];
  banks: BankAccount[];
  series: Record<"invoice" | "proforma" | "debit_note", SeriesOpt[]>;
  services: string[];
  invoiceNotes: string;
};

type LineState = { service: string; description: string; unit: string; quantity: string; price: string; vatKey: VatKey; orderId?: string };
const blankLine = (vatKey: VatKey = "S21", service = ""): LineState => ({ service, description: "", unit: "transport", quantity: "1", price: "", vatKey, orderId: undefined });
const n = (s: string) => parseNumber(s) ?? 0;
const seriesKey = (d: InvoiceDocType): "invoice" | "proforma" | "debit_note" => (d === "proforma" ? "proforma" : d === "debit_note" ? "debit_note" : "invoice");

export function InvoiceForm({ values, ctx }: { values: InvoiceFormValues; ctx: FormCtx }) {
  const isEdit = !!values.id;
  const [docType, setDocType] = useState<InvoiceDocType>(values.docType);
  const [series, setSeries] = useState(values.series ?? "");
  const [partnerId, setPartnerId] = useState(values.partnerId);
  const [orderIds, setOrderIds] = useState<string[]>(values.orderIds);
  const [currency, setCurrency] = useState<Currency>(values.currency);
  const [forceCurrency, setForceCurrency] = useState<Currency | undefined>(undefined);
  const [rate, setRate] = useState(values.exchangeRate);
  const [issueDate, setIssueDate] = useState(values.issueDate);
  const [dueKey, setDueKey] = useState(0);
  const [dueDays, setDueDays] = useState(values.dueDays);
  const [dMode, setDMode] = useState<"percent" | "fixed">(values.discountMode);
  const [dVal, setDVal] = useState(values.discountValue);

  const partner = ctx.clients.find((c) => c.id === partnerId);
  const defaultVat: VatKey = partner ? vatKeyForPartner(partner.country, partner.vatNumber) : "S21";
  const rep = useRepeater<LineState>(
    values.lines.map((l) => ({ service: l.service, description: l.description ?? "", unit: l.unit, quantity: String(l.quantity).replace(".", ","), price: String(l.price).replace(".", ","), vatKey: l.vatKey, orderId: l.orderId })),
    () => blankLine(defaultVat, ctx.services[0] ?? ""),
  );

  const seriesList = ctx.series[seriesKey(docType)];
  const activeSeries = isEdit ? series : (seriesList.find((s) => s.name === series) ?? seriesList.find((s) => s.isDefault) ?? seriesList[0])?.name ?? "";
  const preview = seriesList.find((s) => s.name === activeSeries)?.preview;

  const partnerOrders = ctx.orders.filter((o) => o.clientId === partnerId);
  const lockedCurrency = orderIds.length ? ctx.orders.find((o) => o.id === orderIds[0])?.currency : undefined;

  function dropLines(test: (l: LineState) => boolean) {
    const keep = rep.items.map((i) => i.value).filter((l) => !test(l));
    rep.setAll(keep.length ? keep : [blankLine(defaultVat, ctx.services[0] ?? "")]);
  }

  function pickPartner(id: string) {
    setPartnerId(id);
    if (isEdit) return;
    const c = ctx.clients.find((x) => x.id === id);
    // drop lines & orders of the previous client
    dropLines((l) => !!l.orderId);
    setOrderIds([]);
    if (c) {
      setDueDays(c.dueDays);
      setDueKey((k) => k + 1);
      setForceCurrency(c.currency);
      setCurrency(c.currency);
    }
  }

  function toggleOrder(o: OrderOption, on: boolean) {
    if (on) {
      const blank = rep.items.length === 1 && !rep.items[0].value.service && !rep.items[0].value.description && !n(rep.items[0].value.price);
      const add = o.lines.map<LineState>((l) => ({ service: l.service, description: l.description ?? "", unit: l.unit, quantity: String(l.quantity).replace(".", ","), price: String(l.price).replace(".", ","), vatKey: l.vatKey, orderId: l.orderId }));
      if (blank) rep.setAll(add);
      else for (const l of add) rep.add(l);
      setOrderIds((x) => [...x, o.id]);
      setForceCurrency(o.currency);
      setCurrency(o.currency);
      setDueDays(o.dueDays);
      setDueKey((k) => k + 1);
    } else {
      dropLines((l) => l.orderId === o.id);
      setOrderIds((x) => x.filter((i) => i !== o.id));
    }
  }

  const parsed = rep.items.map((it) => ({ quantity: n(it.value.quantity), price: n(it.value.price), vatKey: it.value.vatKey }));
  const disc = { mode: dMode, value: n(dVal) };
  const totals = invoiceTotals(parsed, disc);
  const groups = vatBreakdown(parsed, disc);
  const fx = n(rate);
  const bankDefaults = values.bankIbans.length ? values.bankIbans : (() => { const m = ctx.banks.filter((b) => !b.currency || b.currency === values.currency); return (m.length ? m : ctx.banks).map((b) => b.iban); })();
  const specialVat = [...new Set(rep.items.map((i) => i.value.vatKey))].filter((k) => VAT_NOTE[k]);

  return (
    <ActionForm action={saveInvoice} className="space-y-6">
      {isEdit ? <input type="hidden" name="id" value={values.id} /> : null}
      <FormSection title="Document">
        <Field label="Tip document" name="docType" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="docType" name="docType" value={docType} onChange={(e) => { setDocType(e.target.value as InvoiceDocType); setSeries(""); }} className="a-select" disabled={isEdit}>
            {Object.entries(INVOICE_DOC_TYPES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          {isEdit ? <input type="hidden" name="docType" value={docType} /> : null}
        </Field>
        <Field label="Serie" name="series" className="col-span-6 md:col-span-2">
          {isEdit ? (
            <input id="series" className="a-input" value={series} readOnly />
          ) : (
            <select id="series" name="series" value={activeSeries} onChange={(e) => setSeries(e.target.value)} className="a-select">
              {seriesList.map((s) => (
                <option key={s.name} value={s.name}>{s.name}</option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Număr" name="number" hint={isEdit ? undefined : "Se atribuie la salvare."} className="col-span-6 md:col-span-2">
          <input id="number" className="a-input" value={isEdit ? (values.number ?? "") : (preview ?? "—")} readOnly aria-readonly />
        </Field>
        <Field label="Modalitate de plată" name="paymentMethod" required className="col-span-12 sm:col-span-6 md:col-span-3">
          <select id="paymentMethod" name="paymentMethod" defaultValue={values.paymentMethod} className="a-select">
            {Object.entries(PAYMENT_METHODS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Întocmit de" name="issuedBy" className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="issuedBy" name="issuedBy" defaultValue={values.issuedBy} className="a-input" />
        </Field>

        <Field label="Partener (client)" name="partnerId" required className="col-span-12 md:col-span-6">
          <select id="partnerId" name="partnerId" value={partnerId} onChange={(e) => pickPartner(e.target.value)} className="a-select" required>
            <option value="">Alege clientul…</option>
            {ctx.clients.map((c) => (
              <option key={c.id} value={c.id}>{c.name} {c.country !== "RO" ? `(${COUNTRIES[c.country] ?? c.country})` : ""}</option>
            ))}
          </select>
          <FieldError name="partnerId" />
        </Field>
        <div className="col-span-12 md:col-span-6">
          <p className="a-field-label">Comenzi nefacturate ale clientului</p>
          {!partnerId ? (
            <p className="text-[0.8125rem] text-ink-3">Alege întâi clientul.</p>
          ) : partnerOrders.length === 0 ? (
            <p className="text-[0.8125rem] text-ink-3">Clientul nu are comenzi nefacturate.</p>
          ) : (
            <ul className="max-h-44 space-y-1 overflow-auto rounded-xl border border-line p-2">
              {partnerOrders.map((o) => {
                const on = orderIds.includes(o.id);
                const blocked = !on && !!lockedCurrency && lockedCurrency !== o.currency;
                return (
                  <li key={o.id}>
                    <label className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-[0.8125rem] ${blocked ? "opacity-50" : "cursor-pointer hover:bg-[var(--tone-grey-bg)]"}`}>
                      <input type="checkbox" name="orderIds" value={o.id} checked={on} disabled={blocked} onChange={(e) => toggleOrder(o, e.target.checked)} className="a-check mt-0.5" />
                      <span className="min-w-0 flex-1">{o.label}</span>
                      <span className="tabular text-ink-3">{o.currency}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {lockedCurrency ? <p className="a-field-hint">Nu poți combina monede diferite pe aceeași factură.</p> : null}
        </div>

        <div className="col-span-12">
          <p className="a-field-label">Conturi bancare afișate pe factură</p>
          {ctx.banks.length === 0 ? (
            <p className="text-[0.8125rem] text-ink-3">Nu ai conturi bancare în Setări › Firma ta. IBAN-urile lipsesc din factură și din XML.</p>
          ) : (
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {ctx.banks.map((b) => (
                <label key={b.iban} className="inline-flex items-center gap-2 text-[0.875rem]">
                  <input type="checkbox" name="bankIbans" value={b.iban} defaultChecked={bankDefaults.includes(b.iban)} className="a-check" />
                  <span className="tabular">{b.iban}</span>
                  <span className="text-ink-3">{[b.bank, b.currency].filter(Boolean).join(" · ")}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </FormSection>

      <FormSection title="Date și valută" subtitle="Câmpurile BT-10 / BT-12 / BT-16 se transmit în e-Factura.">
        <Field label="Referința cumpărătorului (BT-10)" name="buyerRef" className="col-span-12 sm:col-span-4">
          <input id="buyerRef" name="buyerRef" defaultValue={values.buyerRef} className="a-input" />
        </Field>
        <Field label="Referința contractului (BT-12)" name="contractRef" className="col-span-12 sm:col-span-4">
          <input id="contractRef" name="contractRef" defaultValue={values.contractRef} className="a-input" />
        </Field>
        <Field label="Nr. aviz (BT-16)" name="despatchRef" className="col-span-12 sm:col-span-4">
          <input id="despatchRef" name="despatchRef" defaultValue={values.despatchRef} className="a-input" />
        </Field>
        <DueFields key={dueKey} baseName="issueDate" baseLabel="Dată emitere" defaultBase={issueDate} defaultDays={dueDays} onBase={setIssueDate} />
        <div className="col-span-12 md:col-span-3" aria-hidden />
        <CurrencyFx defaultCurrency={values.currency} defaultRate={values.exchangeRate} dateName="issueDate" forceCurrency={forceCurrency} onCurrency={setCurrency} onRate={setRate} />
        <Field label="Monedă contabilizare" name="accountingCurrency" className="col-span-6 sm:col-span-4 md:col-span-3">
          <input id="accountingCurrency" name="accountingCurrency" value="RON" readOnly className="a-input" />
        </Field>
        <Field label="Cont contabil" name="account" className="col-span-6 sm:col-span-4 md:col-span-3">
          <input id="account" name="account" defaultValue={values.account} className="a-input" inputMode="numeric" />
        </Field>
      </FormSection>

      <FormSection
        title="Rânduri factură"
        actions={<AddRowButton onClick={() => rep.add()}>Adaugă rând nou</AddRowButton>}
      >
        <div className="col-span-12 space-y-3">
          <datalist id="services">
            {ctx.services.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          {rep.items.map((it, i) => {
            const l = it.value;
            const net = round2(n(l.quantity) * n(l.price));
            const rate = VAT_CODES.find((v) => v.key === l.vatKey)?.rate ?? 0;
            const vat = round2((net * rate) / 100);
            return (
              <div key={it.key} className="grid grid-cols-12 gap-2 rounded-xl border border-line p-3">
                <div className="col-span-12 md:col-span-5">
                  <label className="a-field-label" htmlFor={`lines.${i}.service`}>Serviciu</label>
                  <input id={`lines.${i}.service`} name={`lines.${i}.service`} list="services" value={l.service} onChange={(e) => rep.update(it.key, { service: e.target.value })} className="a-input" />
                </div>
                <div className="col-span-12 md:col-span-7">
                  <label className="a-field-label" htmlFor={`lines.${i}.description`}>Descriere</label>
                  <textarea id={`lines.${i}.description`} name={`lines.${i}.description`} rows={2} value={l.description} onChange={(e) => rep.update(it.key, { description: e.target.value })} className="a-textarea" />
                </div>
                <div className="col-span-6 md:col-span-2">
                  <label className="a-field-label" htmlFor={`lines.${i}.unit`}>U.M.</label>
                  <select id={`lines.${i}.unit`} name={`lines.${i}.unit`} value={l.unit} onChange={(e) => rep.update(it.key, { unit: e.target.value })} className="a-select">
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-6 md:col-span-1">
                  <label className="a-field-label" htmlFor={`lines.${i}.quantity`}>Cant.</label>
                  <input id={`lines.${i}.quantity`} name={`lines.${i}.quantity`} inputMode="decimal" value={l.quantity} onChange={(e) => rep.update(it.key, { quantity: e.target.value })} className="a-input" />
                </div>
                <div className="col-span-6 md:col-span-2">
                  <label className="a-field-label" htmlFor={`lines.${i}.price`}>Preț ({currency})</label>
                  <input id={`lines.${i}.price`} name={`lines.${i}.price`} inputMode="decimal" value={l.price} onChange={(e) => rep.update(it.key, { price: e.target.value })} className="a-input" />
                </div>
                <div className="col-span-6 md:col-span-3">
                  <label className="a-field-label" htmlFor={`lines.${i}.vatKey`}>Cotă TVA</label>
                  <select id={`lines.${i}.vatKey`} name={`lines.${i}.vatKey`} value={l.vatKey} onChange={(e) => rep.update(it.key, { vatKey: e.target.value as VatKey })} className="a-select">
                    {VAT_CODES.map((v) => (
                      <option key={v.key} value={v.key}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-10 md:col-span-3">
                  <p className="a-field-label">Val. TVA · Total</p>
                  <p className="tabular py-2 text-[0.875rem] text-ink">
                    {fmtMoney(vat, currency)} · <span className="font-medium">{fmtMoney(round2(net + vat), currency)}</span>
                  </p>
                </div>
                <div className="col-span-2 flex items-end justify-end md:col-span-1">
                  <RemoveRowButton onClick={() => rep.remove(it.key)} />
                </div>
                <input type="hidden" name={`lines.${i}.orderId`} value={l.orderId ?? ""} />
              </div>
            );
          })}
          <FieldError name="lines" />
          {specialVat.length ? (
            <Notice tone="blue" title="Mențiuni legale">
              {specialVat.map((k) => VAT_NOTE[k]).join(" · ")} — apar automat pe factură și în XML.
            </Notice>
          ) : null}
        </div>

        <div className="col-span-12 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
          <div className="grid grid-cols-2 gap-2 self-start">
            <div>
              <label className="a-field-label" htmlFor="discountMode">Discount</label>
              <select id="discountMode" name="discountMode" value={dMode} onChange={(e) => setDMode(e.target.value as "percent" | "fixed")} className="a-select">
                <option value="percent">Procent (%)</option>
                <option value="fixed">Valoare fixă ({currency})</option>
              </select>
            </div>
            <div>
              <label className="a-field-label" htmlFor="discountValue">Valoare discount</label>
              <input id="discountValue" name="discountValue" inputMode="decimal" value={dVal} onChange={(e) => setDVal(e.target.value)} className="a-input" />
            </div>
          </div>
          <dl className="ml-auto w-full max-w-sm space-y-1 text-[0.875rem]">
            {groups.map((g) => (
              <div key={g.key} className="flex justify-between text-ink-3">
                <dt>Bază {g.code} {g.rate}%: {fmtMoney(g.net, currency)}</dt>
                <dd className="tabular">TVA {fmtMoney(g.vat, currency)}</dd>
              </div>
            ))}
            <div className="flex justify-between"><dt className="text-ink-2">Total fără TVA</dt><dd className="tabular">{fmtMoney(totals.net, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">TVA</dt><dd className="tabular">{fmtMoney(totals.vat, currency)}</dd></div>
            <div className="flex justify-between border-t border-line pt-1 text-[1.0625rem] font-semibold"><dt>Total de plată</dt><dd className="tabular">{fmtMoney(totals.total, currency)}</dd></div>
            {currency !== "RON" && fx > 0 ? (
              <div className="flex justify-between text-ink-3"><dt>Echivalent RON (curs {rate})</dt><dd className="tabular">{fmtMoney(round2(totals.total * fx), "RON")}</dd></div>
            ) : null}
          </dl>
        </div>
      </FormSection>

      <FormSection title="Note factură">
        <Field label="Note" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" rows={3} defaultValue={values.notes} className="a-textarea" />
        </Field>
      </FormSection>

      <div className="flex items-center justify-end gap-2">
        <Link href={isEdit ? `/admin/facturi/${values.id}` : "/admin/facturi"} className="a-btn">Renunță</Link>
        <SubmitButton>{isEdit ? "Salvează modificările" : "Emite factura"}</SubmitButton>
      </div>
    </ActionForm>
  );
}
