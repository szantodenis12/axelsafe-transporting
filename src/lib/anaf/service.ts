/**
 * e-Factura workflows on top of the ANAF client: validate / send / check status of issued invoices,
 * import received invoices. Used by the admin server actions AND the cron route. SERVER ONLY.
 */
import { clean } from "@/lib/tms/forms";
import { getCompany, getSetting, saveSetting } from "@/lib/tms/settings";
import { addDays, today, type CarrierData, type CarrierInvoiceData, type ClientData, type InvoiceData, type VendorData, type VendorInvoiceData } from "@/lib/tms/kinds";
import type { Actor, TmsRecord, TmsStore } from "@/lib/tms/types";
import { download, listMessages, status as anafStatus, upload } from "./efactura";
import { getAccessToken } from "./oauth";
import { cuiDigits, parseReceivedInvoice, type ParsedInvoice } from "./received";
import { buildInvoiceUbl } from "./ubl";
import { validateAtAnaf } from "./validate";

if (typeof window !== "undefined") {
  throw new Error("lib/anaf/service must never be bundled for the browser");
}

export const SYSTEM_ACTOR: Actor = { id: null, name: "ANAF (automat)" };
const MAX_SEND_PER_RUN = 20;
const MAX_IMPORT_PER_RUN = 30;
const SEEN_CAP = 3000;

export const companyCif = (vatNumber: string | undefined) => cuiDigits(vatNumber);

async function buildFor(store: TmsStore, inv: TmsRecord<InvoiceData>) {
  const [company, client, original] = await Promise.all([
    getCompany(store),
    store.get<ClientData>(inv.data.partnerId),
    inv.data.stornoOf ? store.get<InvoiceData>(inv.data.stornoOf) : Promise.resolve(null),
  ]);
  const built = buildInvoiceUbl({ invoice: inv, company, client: client?.kind === "client" ? client : null, original });
  return { built, cif: companyCif(company.vatNumber) };
}

function sendable(inv: TmsRecord<InvoiceData>): string | null {
  if (inv.kind !== "invoice") return "Document invalid.";
  if (inv.status === "cancelled") return "Factura este anulată.";
  if (inv.data.docType === "proforma") return "Factura proformă nu se trimite în e-Factura.";
  return null;
}

export type StepResult = { ok: boolean; message: string; messages?: string[] };

/**
 * The public validator cannot identify a buyer without a Romanian CUI and always reports
 * "ERRIdentif: nu a fost identificat cui cumparator" for foreign buyers. Such invoices are uploaded with
 * extern=DA, which is exactly that case, so for them this single message is not an error.
 */
async function validateBuilt(built: { xml: string; validator: "FACT1" | "FCN"; extern: boolean }) {
  const r = await validateAtAnaf(built.xml, built.validator);
  if (r.ok || !built.extern) return r;
  const messages = r.messages.filter((m) => !/ERRIdentif[\s\S]*cui cumparator/i.test(m));
  return messages.length ? { ok: false, messages } : { ok: true, messages: ["Cumpărător din afara României: se trimite cu „extern=DA”, verificarea CUI-ului cumpărătorului nu se aplică."] };
}

/** Validates at the public ANAF validator. `persist` stores the result on the invoice (false in demo). */
export async function validateInvoiceRec(store: TmsStore, actor: Actor, inv: TmsRecord<InvoiceData>, persist: boolean): Promise<StepResult> {
  const bad = sendable(inv);
  if (bad) return { ok: false, message: bad };
  const { built } = await buildFor(store, inv);
  const r = await validateBuilt(built);
  if (persist) {
    await store.update<InvoiceData>(inv.id, { data: { efacturaValidation: { ok: r.ok, messages: r.messages, at: new Date().toISOString() } } }, actor, { action: "document", message: r.ok ? "Validare ANAF: fără erori" : `Validare ANAF: ${r.messages.length} probleme` });
  }
  return { ok: r.ok, message: r.ok ? "Factura este validă la ANAF." : "ANAF a găsit probleme în factură.", messages: r.messages };
}

/** Validates, then uploads to SPV. */
export async function sendInvoiceRec(store: TmsStore, actor: Actor, inv: TmsRecord<InvoiceData>): Promise<StepResult> {
  const bad = sendable(inv);
  if (bad) return { ok: false, message: bad };
  if (inv.data.efactura === "sent" || inv.data.efactura === "confirmed") return { ok: false, message: "Factura a fost deja trimisă în SPV." };
  if (inv.data.efactura === "exempt") return { ok: false, message: "Factura este exceptată de la e-Factura (client din afara României)." };

  const { built, cif } = await buildFor(store, inv);
  if (!cif) return { ok: false, message: "Completează CUI-ul firmei în Setări înainte de trimitere." };
  const v = await validateBuilt(built);
  const validation = { ok: v.ok, messages: v.messages, at: new Date().toISOString() };
  if (!v.ok) {
    await store.update<InvoiceData>(inv.id, { data: { efacturaValidation: validation } }, actor, { action: "document", message: "Validare ANAF: erori, factura nu a fost trimisă" });
    return { ok: false, message: "Factura nu a fost trimisă: ANAF a găsit probleme.", messages: v.messages };
  }
  const token = await getAccessToken(store, actor);
  const up = await upload(token, built.xml, { cif, standard: built.standard, extern: built.extern });
  if (!up.ok || !up.index) {
    await store.update<InvoiceData>(inv.id, { data: { efactura: "invalid", efacturaErrors: up.errors ?? ["Încărcare refuzată."], efacturaValidation: validation } }, actor, { action: "status", message: "e-Factura: încărcare refuzată de ANAF" });
    return { ok: false, message: "ANAF a refuzat încărcarea facturii.", messages: up.errors };
  }
  const now = new Date().toISOString();
  await store.update<InvoiceData>(inv.id, { data: { efactura: "sent", efacturaIndex: up.index, efacturaSentAt: now, efacturaCheckedAt: now, efacturaErrors: undefined, efacturaValidation: validation } }, actor, { action: "status", message: `e-Factura: trimisă în SPV (index ${up.index})` });
  return { ok: true, message: `Factura a fost trimisă în SPV (index ${up.index}).` };
}

/** Checks the upload status (stareMesaj) of a sent invoice. */
export async function refreshInvoiceRec(store: TmsStore, actor: Actor, inv: TmsRecord<InvoiceData>, token?: string): Promise<StepResult> {
  const index = inv.data.efacturaIndex;
  if (!index) return { ok: false, message: "Factura nu are un index de încărcare ANAF." };
  const tk = token ?? (await getAccessToken(store, actor));
  const st = await anafStatus(tk, index);
  const now = new Date().toISOString();
  if (st.stare === "ok") {
    await store.update<InvoiceData>(inv.id, { data: { efactura: "confirmed", efacturaDownloadId: st.downloadId, efacturaErrors: undefined, efacturaCheckedAt: now } }, actor, { action: "status", message: "e-Factura: confirmată de ANAF" });
    return { ok: true, message: "ANAF a confirmat factura." };
  }
  if (st.stare === "nok") {
    let errors = st.errors ?? [];
    if (st.downloadId) {
      try {
        const dl = await download(tk, st.downloadId);
        if (dl.errors.length) errors = dl.errors;
      } catch (err) {
        if (err instanceof Error && err.name === "AnafNotConnectedError") throw err;
      }
    }
    if (!errors.length) errors = ["ANAF a respins factura (fără detalii)."];
    await store.update<InvoiceData>(inv.id, { data: { efactura: "invalid", efacturaDownloadId: st.downloadId, efacturaErrors: errors, efacturaCheckedAt: now } }, actor, { action: "status", message: "e-Factura: respinsă de ANAF" });
    return { ok: false, message: "ANAF a respins factura.", messages: errors };
  }
  if (st.stare === "in prelucrare") {
    await store.update<InvoiceData>(inv.id, { data: { efacturaCheckedAt: now } }, actor);
    return { ok: true, message: "ANAF încă prelucrează factura. Verifică din nou peste câteva minute." };
  }
  const errors = st.errors ?? [`Stare ANAF: ${st.stare}`];
  await store.update<InvoiceData>(inv.id, { data: { efactura: "invalid", efacturaErrors: errors, efacturaCheckedAt: now } }, actor, { action: "status", message: "e-Factura: ANAF nu a preluat fișierul" });
  return { ok: false, message: "ANAF nu a preluat fișierul.", messages: errors };
}

/** Sends every invoice that is still "not_validated", oldest first (max 20 per run). */
export async function sendPendingInvoices(store: TmsStore, actor: Actor, canSend?: (inv: TmsRecord<InvoiceData>) => boolean): Promise<{ sent: number; failed: number; remaining: number; errors: string[] }> {
  const pending = (await store.all<InvoiceData>("invoice"))
    .filter((r) => r.data.efactura === "not_validated" && r.status !== "cancelled" && r.data.docType !== "proforma" && (!canSend || canSend(r)))
    .sort((a, b) => a.data.issueDate.localeCompare(b.data.issueDate));
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];
  for (const inv of pending.slice(0, MAX_SEND_PER_RUN)) {
    const r = await sendInvoiceRec(store, actor, inv);
    if (r.ok) sent++;
    else {
      failed++;
      errors.push(`${inv.number ?? inv.id}: ${r.messages?.[0] ?? r.message}`);
    }
  }
  return { sent, failed, remaining: Math.max(0, pending.length - MAX_SEND_PER_RUN), errors };
}

/** Polls every invoice sent in the last 30 days that is still "sent". */
export async function pollSentInvoices(store: TmsStore, actor: Actor): Promise<{ checked: number; confirmed: number; rejected: number }> {
  const cutoff = Date.now() - 30 * 86_400_000;
  const sent = (await store.all<InvoiceData>("invoice")).filter((r) => r.data.efactura === "sent" && r.data.efacturaIndex && Date.parse(r.data.efacturaSentAt ?? r.updatedAt) >= cutoff);
  if (!sent.length) return { checked: 0, confirmed: 0, rejected: 0 };
  const token = await getAccessToken(store, actor);
  let confirmed = 0;
  let rejected = 0;
  for (const inv of sent) {
    const r = await refreshInvoiceRec(store, actor, inv, token);
    if (r.ok && r.message.includes("confirmat")) confirmed++;
    else if (!r.ok) rejected++;
  }
  return { checked: sent.length, confirmed, rejected };
}

/* ───────── received invoices ───────── */

export type UnmatchedReceived = { id: string; receivedAt: string; parsed: ParsedInvoice; file: { path: string; name: string } };
export type ReceivedState = { lastSyncAt?: string; lastSummary?: string; seen: string[]; items: UnmatchedReceived[] };
const RECEIVED_KEY = "anaf_received";

export const getReceived = (store: TmsStore) => getSetting<ReceivedState>(store, RECEIVED_KEY, { seen: [], items: [] });
const saveReceived = (store: TmsStore, actor: Actor, s: ReceivedState) => saveSetting(store, RECEIVED_KEY, s as unknown as Record<string, unknown>, actor);

async function receivedRecordId(store: TmsStore, actor: Actor): Promise<string> {
  const { rows } = await store.list("setting", { where: { key: RECEIVED_KEY }, limit: 1, archived: "all" });
  if (rows[0]) return rows[0].id;
  return (await saveReceived(store, actor, { seen: [], items: [] })).id;
}

const cuiOf = (p: TmsRecord<CarrierData | VendorData>) => cuiDigits(p.data.vatNumber);

/** Creates the carrier / vendor invoice (and the partner when `createPartner`). Returns the new record id. */
async function createReceivedRecord(store: TmsStore, actor: Actor, p: ParsedInvoice, as: "carrier" | "vendor", partnerId: string, messageId: string, file: { path: string; name: string }): Promise<string> {
  const issueDate = p.issueDate;
  const dueDate = p.dueDate ?? addDays(issueDate, 30);
  const dueDays = Math.max(0, Math.round((Date.parse(`${dueDate}T12:00:00Z`) - Date.parse(`${issueDate}T12:00:00Z`)) / 86_400_000));
  const sign = p.creditNote ? -1 : 1;
  const totals = { net: sign * p.totals.net, vat: sign * p.totals.vat, total: sign * p.totals.total };
  const title = `${p.supplierName} — ${p.number}`;
  if (as === "carrier") {
    const data: CarrierInvoiceData = clean({
      docType: p.creditNote ? ("storno" as const) : ("invoice" as const),
      partnerId,
      partnerName: p.supplierName,
      invoiceNumber: p.number,
      orderIds: [],
      paymentMethod: "transfer" as const,
      anafIndex: messageId,
      issueDate,
      receivedDate: today(),
      dueDays,
      dueDate,
      currency: p.currency,
      lines: p.lines.map((l) => ({ description: l.description, unit: undefined, quantity: sign * l.quantity, price: l.price, vatRate: l.vatRate })),
      notes: "Importată automat din ANAF SPV.",
      totals,
      paid: 0,
      file,
    });
    return (await store.insert<CarrierInvoiceData>("carrier_invoice", { number: p.number, status: "unpaid", title, data }, actor, "Importată din ANAF SPV")).id;
  }
  const data: VendorInvoiceData = clean({
    partnerId,
    partnerName: p.supplierName,
    invoiceNumber: p.number,
    description: "Importată automat din ANAF SPV.",
    category: "Altele",
    expenseType: "indirect" as const,
    anafIndex: messageId,
    issueDate,
    dueDate,
    currency: p.currency,
    lines: p.lines.map((l) => ({ description: l.description, quantity: sign * l.quantity, price: l.price, vatRate: l.vatRate })),
    totals,
    paid: 0,
    file,
  });
  return (await store.insert<VendorInvoiceData>("vendor_invoice", { number: p.number, status: "unpaid", title, data }, actor, "Importată din ANAF SPV")).id;
}

/** Imports the received invoices of the last 60 days that were not imported yet. */
export async function syncReceivedInvoices(store: TmsStore, actor: Actor): Promise<{ imported: number; unmatched: number; skipped: number; remaining: number }> {
  const company = await getCompany(store);
  const cif = companyCif(company.vatNumber);
  if (!cif) throw new Error("Completează CUI-ul firmei în Setări înainte de sincronizare.");
  const token = await getAccessToken(store, actor);
  const messages = (await listMessages(token, 60, cif, "P")).sort((a, b) => a.dataCreare.localeCompare(b.dataCreare));

  const [state, carriers, vendors, carrierInv, vendorInv] = await Promise.all([
    getReceived(store),
    store.all<CarrierData>("carrier"),
    store.all<VendorData>("vendor"),
    store.all<CarrierInvoiceData>("carrier_invoice"),
    store.all<VendorInvoiceData>("vendor_invoice"),
  ]);
  const done = new Set<string>([...state.seen, ...state.items.map((i) => i.id)]);
  for (const r of carrierInv) if (r.data.anafIndex) done.add(r.data.anafIndex);
  for (const r of vendorInv) if (r.data.anafIndex) done.add(r.data.anafIndex);

  const todo = messages.filter((m) => !done.has(m.id));
  let imported = 0;
  let unmatched = 0;
  let skipped = 0;
  const batch = todo.slice(0, MAX_IMPORT_PER_RUN);
  for (const m of batch) {
    try {
      const dl = await download(token, m.id);
      const parsed = dl.xml ? parseReceivedInvoice(dl.xml) : null;
      if (!parsed) {
        skipped++;
        state.seen.push(m.id);
        continue;
      }
      const cui = parsed.supplierCui || cuiDigits(m.cifEmitent);
      const carrier = cui ? carriers.find((c) => cuiOf(c) === cui) : undefined;
      const vendor = !carrier && cui ? vendors.find((v) => cuiOf(v) === cui) : undefined;
      const owner = carrier ?? vendor;
      const bytes = new TextEncoder().encode(dl.xml);
      const fileName = `${parsed.number.replace(/[^\w.-]+/g, "_")}.xml`;
      const holder = owner ? owner.id : await receivedRecordId(store, actor);
      const path = await store.uploadFile(holder, { name: fileName, type: "application/xml", bytes });
      const file = { path, name: fileName };
      if (owner) {
        await createReceivedRecord(store, actor, { ...parsed, supplierCui: cui }, carrier ? "carrier" : "vendor", owner.id, m.id, file);
        imported++;
      } else {
        state.items.push({ id: m.id, receivedAt: m.dataCreare, parsed: { ...parsed, supplierCui: cui }, file });
        unmatched++;
      }
      state.seen.push(m.id);
    } catch (err) {
      if (err instanceof Error && err.name === "AnafNotConnectedError") throw err;
      console.error("[anaf] import failed for a received invoice:", err instanceof Error ? err.message : "error");
      skipped++;
    }
  }
  const remaining = Math.max(0, todo.length - batch.length);
  const summary = `${imported} importate, ${unmatched} neasociate${skipped ? `, ${skipped} omise` : ""}${remaining ? `, ${remaining} rămase pentru următoarea rulare` : ""}`;
  await saveReceived(store, actor, { lastSyncAt: new Date().toISOString(), lastSummary: summary, seen: state.seen.slice(-SEEN_CAP), items: state.items });
  return { imported, unmatched, skipped, remaining };
}

/** Turns an unmatched received invoice into a carrier / vendor invoice (creating the partner when needed). */
export async function createFromUnmatched(store: TmsStore, actor: Actor, messageId: string, as: "carrier" | "vendor"): Promise<string> {
  const state = await getReceived(store);
  const item = state.items.find((i) => i.id === messageId);
  if (!item) throw new Error("Factura nu mai este în lista de neasociate.");
  const p = item.parsed;
  const kind = as === "carrier" ? "carrier" : "vendor";
  const partners = await store.all<CarrierData | VendorData>(kind);
  let partnerId = p.supplierCui ? partners.find((x) => cuiOf(x) === p.supplierCui)?.id : undefined;
  if (!partnerId) {
    const data = { name: p.supplierName || `CUI ${p.supplierCui}`, vatNumber: p.supplierCui || undefined, address: { country: "RO" }, contacts: [], banks: [], source: "ANAF SPV" };
    partnerId = (await store.insert<CarrierData | VendorData>(kind, { title: data.name, data: clean(data) }, actor, "Creat din factura primită prin ANAF SPV")).id;
  }
  const id = await createReceivedRecord(store, actor, p, as, partnerId, item.id, item.file);
  await saveReceived(store, actor, { ...state, items: state.items.filter((i) => i.id !== messageId) });
  return id;
}

export async function dismissUnmatched(store: TmsStore, actor: Actor, messageId: string): Promise<void> {
  const state = await getReceived(store);
  await saveReceived(store, actor, { ...state, items: state.items.filter((i) => i.id !== messageId) });
}
