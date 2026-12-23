/**
 * Tools exposed to Claude through the MCP endpoint — SERVER ONLY.
 * Every tool runs as the user of the OAuth token: role access mirrors src/lib/admin/access.ts (accounting only sees the
 * financial area), locks mirror src/lib/tms/lock.ts, and writes use the same data shapes / numbering as the UI actions.
 * Output is compact JSON text (ids + admin URLs so Claude can link to the record).
 */
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { canAccess } from "@/lib/admin/access";
import { isAdminDemo } from "@/lib/admin/demo";
import { getUserRepository } from "@/lib/leads/repository";
import { computeAlerts, ALERT_TABS, type AlertTab } from "@/lib/tms/alerts";
import { fmtMoney } from "@/lib/tms/format";
import { bnrRate } from "@/lib/tms/fx";
import {
  COUNTRIES,
  CURRENCIES,
  ORDER_STATUS,
  TASK_PRIORITY,
  TRANSPORT_TYPES,
  orderMargin,
  routeLabel,
  type CarrierInvoiceData,
  type Currency,
  type DriverData,
  type InvoiceData,
  type OrderData,
  type PartnerBase,
  type QuoteData,
  type Stop,
  type TaskData,
  type TransportType,
  type VehicleData,
  type VendorInvoiceData,
} from "@/lib/tms/kinds";
import { canModify, LOCK_ERROR, lockReason } from "@/lib/tms/lock";
import { defaultSeries, nextDocNumber } from "@/lib/tms/settings";
import { statusOf } from "@/lib/tms/status";
import { vehicleDriverIds } from "@/lib/tms/vehicle-drivers";
import { nextUnload, plannedUnloadMs } from "@/lib/tms/trip";
import { orderPlates, plateMatches } from "@/lib/tms/plates";
import { computeProgress, TRIP_STATUS_LABEL } from "@/lib/tms/progress";
import type { RouteData } from "@/lib/tms/kinds";
import type { Actor, TmsKind, TmsRecord, TmsStore } from "@/lib/tms/types";
import { stampsFor } from "@/app/admin/(crm)/comenzi/_components/status";
import { isOpen, isOverdue, loadDocs, loadRates, parseParams, remainingByCur, selectOrders, sumFin, todayIso, type Doc, type OrderRec } from "@/app/admin/(crm)/rapoarte/_lib/core";
import type { McpUser } from "./oauth";

if (typeof window !== "undefined") {
  throw new Error("lib/mcp/tools must never be bundled for the browser");
}

export type ToolCtx = { store: TmsStore; user: McpUser; actor: Actor; origin: string };

const DEMO_MSG = "Mod demo — doar citire. Modificările nu sunt salvate în această instalare.";
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Folosește formatul AAAA-LL-ZZ");
const limitArg = (max: number, def: number) => z.number().int().min(1).max(max).optional().describe(`Număr maxim de rezultate (implicit ${def}, maxim ${max}).`);

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data) }] });
const fail = (message: string) => ({ isError: true, content: [{ type: "text" as const, text: message }] });

/** Where each record kind lives in the admin (also decides what a role may see). */
const PATHS: Partial<Record<TmsKind, string>> = {
  order: "/admin/comenzi",
  quote: "/admin/cotatii",
  invoice: "/admin/facturi",
  carrier_invoice: "/admin/facturi-transportatori",
  vendor_invoice: "/admin/facturi-furnizori",
  client: "/admin/clienti",
  carrier: "/admin/transportatori",
  vendor: "/admin/furnizori",
  vehicle: "/admin/flota",
  driver: "/admin/angajati",
  location: "/admin/locatii",
  cmr: "/admin/cmr",
  task: "/admin/taskuri",
  incident: "/admin/incidente",
};
const SEARCH_KINDS: TmsKind[] = ["order", "quote", "invoice", "carrier_invoice", "vendor_invoice", "client", "carrier", "vendor", "vehicle", "driver", "location", "cmr", "task", "incident"];

const label = (r: TmsRecord<Record<string, unknown>>) => r.number || r.title || (typeof r.data.name === "string" ? r.data.name : "") || (typeof r.data.plate === "string" ? r.data.plate : "") || r.id.slice(0, 8);

const pick = <T extends object, K extends keyof T>(o: T | undefined, keys: K[]): Partial<Pick<T, K>> => {
  const out: Partial<Pick<T, K>> = {};
  if (!o) return out;
  for (const k of keys) if (o[k] !== undefined && o[k] !== null && (o[k] as unknown) !== "") out[k] = o[k];
  return out;
};

const evt = (e: { at: string; action: string; message?: string; author?: string }) => ({ la: e.at, actiune: e.action, mesaj: e.message, autor: e.author });

export function registerTools(server: McpServer, ctx: ToolCtx) {
  const { store, user, actor, origin } = ctx;
  const demo = isAdminDemo();
  const full = user.role !== "accounting";
  const url = (kind: TmsKind, id: string) => `${origin}${kind === "task" ? "/admin/taskuri?edit=" : `${PATHS[kind] ?? "/admin"}/`}${id}`;
  const mayKind = (kind: TmsKind) => !!PATHS[kind] && canAccess(user.role, PATHS[kind]!);
  const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Eroare necunoscută.");

  async function findRecord<T>(kind: TmsKind, id?: string, numar?: string): Promise<TmsRecord<T> | null> {
    if (id) {
      const r = await store.get<T>(id);
      return r && r.kind === kind && mayKind(kind) ? r : null;
    }
    if (numar && mayKind(kind)) {
      const n = numar.trim().toLowerCase();
      const { rows } = await store.list<T>(kind, { search: numar, limit: 20, archived: "all" });
      return rows.find((r) => (r.number ?? "").toLowerCase() === n) ?? null;
    }
    return null;
  }

  type Cfg<S extends z.ZodRawShape> = { title: string; description: string; input: S; write?: boolean; destructive?: boolean; idempotent?: boolean };
  function tool<S extends z.ZodRawShape>(name: string, cfg: Cfg<S>, fn: (args: z.infer<z.ZodObject<S>>) => Promise<unknown>) {
    server.registerTool(
      name,
      {
        title: cfg.title,
        description: cfg.description,
        inputSchema: cfg.input,
        annotations: { readOnlyHint: !cfg.write, destructiveHint: cfg.write ? !!cfg.destructive : false, idempotentHint: cfg.write ? !!cfg.idempotent : true, openWorldHint: false },
      },
      (async (args: z.infer<z.ZodObject<S>>) => {
        if (cfg.write && demo) return ok(DEMO_MSG);
        try {
          const res = await fn(args);
          if (res && typeof res === "object" && "isError" in res) return res; // fail(...)
          return ok(res);
        } catch (e) {
          console.error(`[mcp] ${name} failed:`, errMsg(e));
          return fail(`Eroare: ${errMsg(e)}`);
        }
      }) as never,
    );
  }

  const short = (r: TmsRecord<Record<string, unknown>>) => ({ id: r.id, tip: r.kind, eticheta: label(r), status: r.status ? statusOf(r.kind, r.status).label : undefined, url: url(r.kind, r.id) });

  /* ───────────────────────── citire ───────────────────────── */

  tool(
    "cauta",
    {
      title: "Căutare globală",
      description: "Caută în toată platforma după text: număr de comandă/factură, nume client sau transportator, CUI, număr de înmatriculare, localitate, note. Returnează înregistrări grupate pe tip, cu id și link. Diacriticele nu contează.",
      input: { text: z.string().min(2).max(80).describe("Textul căutat (minim 2 caractere)."), limit: limitArg(10, 5) },
    },
    async ({ text, limit }) => {
      const kinds = SEARCH_KINDS.filter(mayKind);
      const groups = await Promise.all(kinds.map(async (k) => ({ k, res: await store.list<Record<string, unknown>>(k, { search: text, limit: limit ?? 5, order: "updated_desc" }) })));
      return groups.filter((g) => g.res.rows.length).map((g) => ({ tip: g.k, total: g.res.total, rezultate: g.res.rows.map(short) }));
    },
  );

  if (mayKind("order")) {
    const orderRow = (r: TmsRecord<OrderData>) => {
      const d = r.data;
      const route = d.stops?.length ? routeLabel(d.stops) : undefined;
      return {
        id: r.id,
        numar: r.number,
        status: r.status,
        statusEticheta: statusOf("order", r.status).label,
        data: d.date,
        titlu: r.title,
        ruta: route ? `${route.from} → ${route.to}` : undefined,
        incarcare: d.stops?.find((s) => s.kind === "load")?.date,
        descarcare: [...(d.stops ?? [])].reverse().find((s) => s.kind === "unload")?.date,
        auto: d.vehicle?.plate,
        pretClient: d.client?.price != null ? fmtMoney(d.client.price, d.client.currency) : undefined,
        pretTransportator: d.carrier?.price != null ? fmtMoney(d.carrier.price, d.carrier.currency) : undefined,
        url: url("order", r.id),
      };
    };

    tool(
      "lista_comenzi",
      {
        title: "Listă comenzi",
        description: "Listează comenzile (cele mai noi primele). Filtre opționale: status, client (nume sau parte din nume), număr de înmatriculare, interval de date (data comenzii), text liber. Statusuri: " + Object.entries(ORDER_STATUS).map(([k, v]) => `${k}=${v}`).join(", ") + ".",
        input: {
          status: z.enum(Object.keys(ORDER_STATUS) as [string, ...string[]]).optional(),
          client: z.string().max(80).optional().describe("Numele clientului (sau o parte din el)."),
          plate: z.string().max(20).optional().describe("Număr de înmatriculare al camionului sau remorcii."),
          from: isoDate.optional().describe("Data comenzii de la (inclusiv)."),
          to: isoDate.optional().describe("Data comenzii până la (inclusiv)."),
          text: z.string().max(80).optional().describe("Text liber (rută, referință, notițe …)."),
          limit: limitArg(50, 20),
        },
      },
      async ({ status, client, plate, from, to, text, limit }) => {
        const search = [client, text].filter(Boolean).join(" ") || undefined;
        const filtered = !!(from || to || plate);
        const res = await store.list<OrderData>("order", { status, search, order: "created_desc", limit: filtered ? 1000 : limit ?? 20 });
        let rows = res.rows;
        if (from || to) rows = rows.filter((r) => (!from || r.data.date >= from) && (!to || r.data.date <= to));
        if (plate) {
          const vehiclePlates = new Map((await store.all<{ plate?: string }>("vehicle")).map((v) => [v.id, v.data.plate ?? ""] as const));
          rows = rows.filter((r) => plateMatches(orderPlates(r.data, vehiclePlates), plate));
        }
        const total = filtered ? rows.length : res.total;
        rows = rows.slice(0, limit ?? 20);
        return { total, afisate: rows.length, comenzi: rows.map(orderRow) };
      },
    );

    tool(
      "detalii_comanda",
      {
        title: "Detalii comandă",
        description: "Toate detaliile unei comenzi: părți, rută și opriri, marfă, vehicul/șofer, prețuri și marjă, facturi legate, documente atașate, ultimele evenimente. Dă fie id-ul, fie numărul comenzii (ex. AXL-123).",
        input: { id: z.string().optional().describe("Id-ul înregistrării."), numar: z.string().optional().describe("Numărul comenzii, ex. AXL-123.") },
      },
      async ({ id, numar }) => {
        const rec = await findRecord<OrderData>("order", id, numar);
        if (!rec) return fail("Comanda nu a fost găsită.");
        const d = rec.data;
        const margin = orderMargin(d);
        const [invoices, events] = await Promise.all([d.invoiceIds?.length ? store.getMany<InvoiceData>(d.invoiceIds) : Promise.resolve([]), store.events(rec.id)]);
        return {
          ...orderRow(rec),
          blocata: lockReason("order", rec) ?? false,
          transport: TRANSPORT_TYPES[d.transportType],
          referintaClient: d.clientRef,
          responsabil: d.forwarderName,
          client: { id: d.clientId, ...pick(d.client, ["price", "currency", "vatRate", "paymentTermDays"]) },
          transportator: { id: d.carrierId, ...pick(d.carrier, ["price", "currency", "vatRate", "paymentTermDays"]) },
          marja: margin ?? undefined,
          vehicul: d.vehicle,
          marfa: d.cargo,
          opriri: d.stops?.map((s) => pick(s, ["kind", "date", "time", "company", "address", "city", "country", "contact", "reference", "doneAt"])),
          km: d.route?.km,
          ultimaPozitie: d.lastPosition,
          facturi: invoices.map((i) => ({ id: i.id, numar: i.number, status: i.status, total: fmtMoney(i.data.totals?.total, i.data.currency), url: url("invoice", i.id) })),
          documente: (d.files ?? []).map((f) => ({ tip: f.docType, nume: f.name })),
          note: d.notes,
          istoric: events.slice(0, 10).map(evt),
        };
      },
    );
  }

  /* facturi */
  const docRow = (d: Doc, today: string) => ({
    id: d.id,
    numar: d.number,
    partener: d.partnerName,
    emisa: d.issueDate,
    scadenta: d.dueDate,
    zileIntarziere: d.dueDate && d.dueDate < today ? Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${d.dueDate}T12:00:00Z`)) / 86_400_000) : 0,
    moneda: d.currency,
    total: d.total,
    platit: d.paid,
    rest: d.remaining,
    status: statusOf(d.kind, d.status).label,
    url: url(d.kind, d.id),
  });

  tool(
    "lista_facturi",
    {
      title: "Listă facturi",
      description: "Listează facturi: de la clienți (implicit), de la transportatori sau de la furnizori. Poți filtra doar cele neplătite sau doar cele cu scadența depășită, după partener sau după status. Sortate după scadență (cele mai vechi primele).",
      input: {
        tip: z.enum(["clienti", "transportatori", "furnizori"]).optional().describe("Implicit: clienti."),
        neplatite: z.boolean().optional().describe("Doar facturile cu sumă rămasă de plătit/încasat."),
        scadente: z.boolean().optional().describe("Doar cele cu scadența depășită."),
        partener: z.string().max(80).optional().describe("Numele partenerului (sau o parte din el)."),
        status: z.enum(["unpaid", "partial", "paid", "blocked", "docs_pending"]).optional(),
        limit: limitArg(50, 20),
      },
    },
    async ({ tip, neplatite, scadente, partener, status, limit }) => {
      const set = await loadDocs(store);
      const today = todayIso();
      let docs = tip === "transportatori" ? set.carrier : tip === "furnizori" ? set.vendor : set.invoices;
      docs = docs.filter((d) => d.docType !== "proforma");
      if (neplatite) docs = docs.filter(isOpen);
      if (scadente) docs = docs.filter((d) => isOverdue(d, today));
      if (status) docs = docs.filter((d) => d.status === status);
      if (partener) {
        const q = partener.toLowerCase();
        docs = docs.filter((d) => d.partnerName.toLowerCase().includes(q));
      }
      docs = [...docs].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.issueDate.localeCompare(a.issueDate));
      return { total: docs.length, restPeMoneda: remainingByCur(docs.filter(isOpen)), facturi: docs.slice(0, limit ?? 20).map((d) => docRow(d, today)) };
    },
  );

  tool(
    "detalii_factura",
    {
      title: "Detalii factură",
      description: "Detaliile unei facturi (client, transportator sau furnizor): linii, totaluri, plăți, scadență, status e-Factura. Dă id-ul sau numărul facturii.",
      input: { id: z.string().optional(), numar: z.string().optional().describe("Numărul facturii, ex. AXL-0407.") },
    },
    async ({ id, numar }) => {
      let rec: TmsRecord<InvoiceData | CarrierInvoiceData | VendorInvoiceData> | null = null;
      for (const k of ["invoice", "carrier_invoice", "vendor_invoice"] as const) {
        rec = await findRecord<InvoiceData | CarrierInvoiceData | VendorInvoiceData>(k, id, numar);
        if (rec) break;
      }
      if (!rec) return fail("Factura nu a fost găsită.");
      const d = rec.data as Partial<InvoiceData & CarrierInvoiceData & VendorInvoiceData>;
      return {
        id: rec.id,
        tip: rec.kind,
        numar: rec.number ?? d.invoiceNumber,
        numarFurnizor: d.invoiceNumber,
        status: statusOf(rec.kind, rec.status).label,
        blocata: lockReason(rec.kind, rec) ?? false,
        partener: d.partnerName,
        emisa: d.issueDate,
        scadenta: d.dueDate,
        moneda: d.currency,
        curs: d.exchangeRate,
        totaluri: d.totals,
        platit: d.paid,
        rest: Math.round(((d.totals?.total ?? 0) - (d.paid ?? 0)) * 100) / 100,
        linii: d.lines,
        plati: d.payments,
        comenzi: d.orderIds,
        eFactura: d.efactura,
        note: d.notes,
        url: url(rec.kind, rec.id),
      };
    },
  );

  tool(
    "alerte",
    {
      title: "Alerte",
      description: "Centrul de alerte: facturi scadente/depășite, curse întârziate sau fără poziție, expirări la flotă (ITP, RCA …), angajați, transportatori, clienți. Rezumat pe categorii + primele elemente.",
      input: { categorie: z.enum(Object.keys(ALERT_TABS) as [AlertTab, ...AlertTab[]]).optional().describe("Doar o categorie."), limit: limitArg(60, 30) },
    },
    async ({ categorie, limit }) => {
      const allowed = (tab: AlertTab) => (full ? true : tab === "invoices" || tab === "carrierInvoices");
      const all = (await computeAlerts(store)).filter((a) => allowed(a.tab));
      const summary = Object.entries(ALERT_TABS)
        .filter(([k]) => allowed(k as AlertTab))
        .map(([k, name]) => ({ categorie: k, nume: name, depasite: all.filter((a) => a.tab === k && a.level === "overdue").length, curand: all.filter((a) => a.tab === k && a.level === "soon").length }));
      const items = all
        .filter((a) => !categorie || a.tab === categorie)
        .sort((a, b) => a.days - b.days)
        .slice(0, limit ?? 30)
        .map((a) => ({ categorie: a.tab, nivel: a.level === "overdue" ? "depășit" : "în curând", titlu: a.title, detaliu: a.detail, eticheta: a.badge, data: a.date, zile: a.days, url: `${origin}${a.href}` }));
      return { rezumat: summary, alerte: items };
    },
  );

  if (mayKind("order")) {
    tool(
      "curse_active",
      {
        title: "Curse active",
        description: "Cursele în desfășurare (status „În desfășurare” sau „Marfă încărcată”) cu ultima poziție raportată, % din cursă parcurs, kilometri rămași și ETA estimat la următoarea descărcare, față de ora planificată.",
        input: {},
      },
      async () => {
        const now = Date.now();
        const orders = (await store.all<OrderData>("order")).filter((o) => o.status === "in_progress" || o.status === "loaded");
        const routes = new Map((await store.all<RouteData>("route")).map((r) => [r.id, r.data] as const));
        return orders.map((o) => {
          const d = o.data;
          const route = d.routeId ? routes.get(d.routeId) : undefined;
          const est = computeProgress({ d, geometry: route?.geometry, route, now });
          const plan = plannedUnloadMs(d);
          const next = nextUnload(d);
          return {
            id: o.id,
            numar: o.number,
            titlu: o.title,
            status: statusOf("order", o.status).label,
            auto: d.vehicle?.plate,
            sofer: d.vehicle?.driverName,
            telefonSofer: d.vehicle?.driverPhone,
            pozitie: d.lastPosition ? { lat: d.lastPosition.lat, lon: d.lastPosition.lon, laData: d.lastPosition.at, vechimeMin: Math.round((now - Date.parse(d.lastPosition.at)) / 60_000) } : null,
            urmatoareaDescarcare: next ? `${next.stop.city} (${next.stop.country})` : undefined,
            parcursProcent: est ? est.pct : undefined,
            estimativ: est ? est.estimate : undefined,
            kmRamasi: est ? Math.round(est.remainingKm) : undefined,
            statusSosire: est?.status ? TRIP_STATUS_LABEL[est.status] : undefined,
            etaEstimat: est ? new Date(est.etaMs).toISOString() : undefined,
            descarcarePlanificata: plan ? new Date(plan).toISOString() : undefined,
            intarziereMin: est && plan ? Math.max(0, Math.round((est.etaMs - plan) / 60_000)) : undefined,
            url: url("order", o.id),
          };
        });
      },
    );
  }

  if (mayKind("vehicle")) {
    tool(
      "flota",
      {
        title: "Flotă",
        description: "Vehiculele din flotă cu status, număr, șofer, ultimul kilometraj și documentele/alertele cu expirare (ITP, RCA, rovinietă …). Implicit doar vehiculele active.",
        input: {
          status: z.enum(["active", "inactive", "sold", "toate"]).optional(),
          expira_in_zile: z.number().int().min(0).max(365).optional().describe("Arată doar vehiculele cu un document care expiră în următoarele N zile (sau deja expirat)."),
          text: z.string().max(40).optional().describe("Filtrează după număr / marcă."),
        },
      },
      async ({ status, expira_in_zile, text }) => {
        const today = todayIso();
        const vehicles = (await store.all<VehicleData>("vehicle")).filter((v) => (status === "toate" ? true : (v.data.status ?? "active") === (status ?? "active")));
        const drivers = new Map((await store.getMany<DriverData>(vehicles.flatMap((v) => vehicleDriverIds(v.data)))).map((x) => [x.id, x.data.name]));
        const q = text?.toLowerCase();
        const rows = vehicles
          .filter((v) => !q || `${v.data.plate} ${v.data.make} ${v.data.type ?? ""}`.toLowerCase().includes(q))
          .map((v) => {
            const exp = (v.data.alerts ?? [])
              .filter((a) => !a.done && a.expiry)
              .map((a) => ({ tip: a.type, expira: a.expiry, zile: Math.round((Date.parse(`${a.expiry}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000) }))
              .sort((a, b) => a.zile - b.zile);
            const odo = [...(v.data.odometer ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0];
            return {
              id: v.id,
              numar: v.data.plate,
              marca: v.data.make,
              tip: v.data.type,
              status: statusOf("vehicle", v.data.status).label,
              proprietar: v.data.ownerName,
              soferi: vehicleDriverIds(v.data).map((id) => drivers.get(id)).filter(Boolean),
              ultimulKm: odo ? { km: odo.km, data: odo.date } : undefined,
              expirari: exp.slice(0, 8),
              url: url("vehicle", v.id),
            };
          })
          .filter((r) => expira_in_zile == null || r.expirari.some((e) => e.zile <= expira_in_zile));
        return { total: rows.length, vehicule: rows };
      },
    );
  }

  if (mayKind("client")) {
    tool(
      "parteneri",
      {
        title: "Parteneri",
        description: "Caută clienți, transportatori sau furnizori după nume, CUI, localitate, persoană de contact. Returnează date de contact, termen de plată, status blocat/rating.",
        input: { tip: z.enum(["client", "carrier", "vendor"]).describe("client = clienți, carrier = transportatori, vendor = furnizori."), text: z.string().max(80).optional(), limit: limitArg(30, 15) },
      },
      async ({ tip, text, limit }) => {
        const res = await store.list<PartnerBase>(tip, { search: text, limit: limit ?? 15, order: "updated_desc" });
        return {
          total: res.total,
          parteneri: res.rows.map((r) => ({
            id: r.id,
            nume: r.data.name,
            cui: r.data.vatNumber,
            oras: r.data.address?.city,
            tara: r.data.address?.country,
            blocat: r.data.blocked ? r.data.blockedReason || true : undefined,
            rating: r.data.rating,
            termenPlataZile: r.data.paymentTermDays,
            moneda: r.data.currency,
            contacte: (r.data.contacts ?? []).slice(0, 3).map((c) => pick(c, ["name", "role", "phone", "mobile", "email"])),
            url: url(tip, r.id),
          })),
        };
      },
    );
  }

  tool(
    "rapoarte_sumar",
    {
      title: "Sumar rapoarte (KPI)",
      description: "Indicatori cheie pentru o perioadă (implicit luna curentă): număr comenzi pe status, venit/cost/marjă (în moneda aleasă, la cursul BNR), facturi de încasat și de plătit, sume scadente, încasări și plăți în perioadă. Contabilitatea primește doar partea financiară.",
      input: { from: isoDate.optional(), to: isoDate.optional(), moneda: z.enum(CURRENCIES).optional().describe("Moneda de raportare (implicit EUR).") },
    },
    async ({ from, to, moneda }) => {
      const p = parseParams({ from, to, cur: moneda });
      const today = todayIso();
      const set = await loadDocs(store);
      const open = (docs: Doc[]) => docs.filter((d) => d.docType !== "proforma" && isOpen(d));
      const overdue = (docs: Doc[]) => open(docs).filter((d) => isOverdue(d, today));
      const inPeriod = set.payments.filter((x) => x.date >= p.from && x.date <= p.to);
      const sum = (dir: "in" | "out") => {
        const m: Record<string, number> = {};
        for (const x of inPeriod.filter((y) => y.direction === dir)) m[x.currency] = Math.round(((m[x.currency] ?? 0) + x.amount) * 100) / 100;
        return m;
      };
      const out: Record<string, unknown> = {
        perioada: { de_la: p.from, pana_la: p.to, moneda: p.cur },
        facturiClientiDeIncasat: { nr: open(set.invoices).length, rest: remainingByCur(open(set.invoices)), scadente: { nr: overdue(set.invoices).length, rest: remainingByCur(overdue(set.invoices)) } },
        facturiTransportatoriDePlatit: { nr: open(set.carrier).length, rest: remainingByCur(open(set.carrier)), scadente: { nr: overdue(set.carrier).length, rest: remainingByCur(overdue(set.carrier)) } },
        facturiFurnizoriDePlatit: { nr: open(set.vendor).length, rest: remainingByCur(open(set.vendor)) },
        incasariInPerioada: sum("in"),
        platiInPerioada: sum("out"),
      };
      if (full) {
        const rates = await loadRates();
        const orders = (await store.all<OrderData>("order")) as OrderRec[];
        const rows = selectOrders(orders, p, rates).filter((r) => r.rec.status !== "cancelled");
        const byStatus: Record<string, number> = {};
        for (const r of rows) {
          const l = statusOf("order", r.rec.status).label;
          byStatus[l] = (byStatus[l] ?? 0) + 1;
        }
        const fin = sumFin(rows.flatMap((r) => (r.fin ? [r.fin] : [])));
        out.comenzi = { total: rows.length, peStatus: byStatus, venit: fin.revenue, cost: fin.cost, marja: fin.margin, marjaProcent: fin.pct, faraCursBnr: rows.filter((r) => !r.fin).length || undefined };
      }
      return out;
    },
  );

  tool(
    "curs_bnr",
    {
      title: "Curs valutar BNR",
      description: "Cursul BNR (RON pentru 1 unitate de valută) — cel mai recent, sau cel valabil la o dată din trecut.",
      input: { moneda: z.enum(CURRENCIES).optional().describe("Implicit: toate monedele."), data: isoDate.optional().describe("Data (ultima publicare până la această dată).") },
    },
    async ({ moneda, data }) => {
      const list: Currency[] = moneda ? [moneda] : CURRENCIES.filter((c) => c !== "RON");
      const rates = await Promise.all(list.map(async (c) => ({ moneda: c, rate: await bnrRate(c, data) })));
      return rates.map((r) => ({ moneda: r.moneda, ron: r.rate?.rate ?? null, data: r.rate?.date || data || null }));
    },
  );

  /* ───────────────────────── scriere ───────────────────────── */
  if (!full) return; // contabilitatea: doar citire

  tool(
    "creeaza_task",
    {
      title: "Creează task",
      description: "Adaugă un task în Panoul de task-uri, opțional legat de o comandă / client / factură etc. (dă id-ul înregistrării). Responsabil: „eu” sau numele unui utilizator activ.",
      input: {
        titlu: z.string().min(2).max(160),
        descriere: z.string().max(2000).optional(),
        scadenta: isoDate.optional(),
        prioritate: z.enum(Object.keys(TASK_PRIORITY) as [string, ...string[]]).optional().describe("low | normal | high | urgent (implicit normal)."),
        responsabil: z.string().max(80).optional().describe("„eu” sau numele utilizatorului."),
        inregistrare_id: z.string().optional().describe("Id-ul comenzii/clientului/etc. de care se leagă."),
      },
      write: true,
    },
    async ({ titlu, descriere, scadenta, prioritate, responsabil, inregistrare_id }) => {
      let assigneeId: string | undefined;
      let assigneeName: string | undefined;
      if (responsabil) {
        if (/^(eu|me|mine)$/i.test(responsabil.trim())) {
          assigneeId = user.id ?? undefined;
          assigneeName = user.name;
        } else {
          const users = (await (await getUserRepository())?.list())?.filter((u) => u.active) ?? [];
          const q = responsabil.trim().toLowerCase();
          const hit = users.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase() === q);
          if (hit.length !== 1) return fail(hit.length ? `Mai mulți utilizatori se potrivesc cu „${responsabil}”: ${hit.map((u) => u.name).join(", ")}.` : `Nu există utilizator activ „${responsabil}”.`);
          assigneeId = hit[0].id;
          assigneeName = hit[0].name;
        }
      }
      let related: TaskData["related"];
      if (inregistrare_id) {
        const target = await store.get(inregistrare_id);
        if (!target || !mayKind(target.kind)) return fail("Înregistrarea indicată nu există.");
        related = { kind: target.kind, id: target.id, label: [target.number, target.title].filter(Boolean).join(" · ") || target.kind };
      }
      const data = JSON.parse(JSON.stringify({ description: descriere, priority: prioritate ?? "normal", dueDate: scadenta, assigneeId, assigneeName, related })) as TaskData;
      const rec = await store.insert<TaskData>("task", { title: titlu, status: "todo", data }, actor);
      return { ok: true, mesaj: "Task creat.", id: rec.id, url: url("task", rec.id), responsabil: assigneeName };
    },
  );

  tool(
    "adauga_nota",
    {
      title: "Adaugă notă",
      description: "Adaugă o notă (apare în istoricul înregistrării, semnată „<utilizator> (via Claude)”) la o comandă, factură, client, vehicul etc.",
      input: { inregistrare_id: z.string().describe("Id-ul înregistrării."), nota: z.string().min(1).max(2000) },
      write: true,
    },
    async ({ inregistrare_id, nota }) => {
      const rec = await store.get(inregistrare_id);
      if (!rec || rec.archived || !mayKind(rec.kind)) return fail("Înregistrarea nu există.");
      if (!canModify(user, rec.kind, rec)) return fail(LOCK_ERROR); // finalized orders / invoices: owner only
      await store.addEvent(rec.id, "note", nota.trim(), actor);
      return { ok: true, mesaj: "Nota a fost adăugată.", url: url(rec.kind, rec.id) };
    },
  );

  tool(
    "schimba_status_comanda",
    {
      title: "Schimbă statusul unei comenzi",
      description: "Schimbă statusul unei comenzi (aceleași reguli ca în platformă: comenzile finalizate sunt blocate și le poate modifica doar contul principal). Statusuri: " + Object.entries(ORDER_STATUS).map(([k, v]) => `${k}=${v}`).join(", ") + ".",
      input: { comanda_id: z.string().optional(), numar: z.string().optional().describe("Numărul comenzii, ex. AXL-123."), status: z.enum(Object.keys(ORDER_STATUS) as [string, ...string[]]) },
      write: true,
      idempotent: true,
    },
    async ({ comanda_id, numar, status }) => {
      const o = await findRecord<OrderData>("order", comanda_id, numar);
      if (!o) return fail("Comanda nu a fost găsită.");
      if (!canModify(user, "order", o)) return fail(LOCK_ERROR);
      const next = ORDER_STATUS[status as keyof typeof ORDER_STATUS];
      if (o.status === status) return { ok: true, mesaj: `Comanda ${o.number} are deja statusul ${next}.`, url: url("order", o.id) };
      const from = statusOf("order", o.status).label;
      await store.update<OrderData>(o.id, { status, data: stampsFor(status, o.data) }, actor, { action: "status", message: next });
      return { ok: true, mesaj: `Comanda ${o.number}: ${from} → ${next}.`, url: url("order", o.id) };
    },
  );

  const stopInput = z.object({
    oras: z.string().min(1).max(80),
    tara: z.string().length(2).describe("Cod ISO2, ex. RO, DE."),
    adresa: z.string().max(200).optional(),
    data: isoDate.optional(),
    ora: z.string().max(5).optional(),
  });

  tool(
    "creeaza_cotatie",
    {
      title: "Creează cotație (ciornă)",
      description: "Creează o cotație nouă (status „Disponibilă”) din date structurate: client, locul și data încărcării/descărcării, preț oferit și monedă. Numărul se alocă automat din seria de cotații.",
      input: {
        client_id: z.string().optional().describe("Id-ul clientului existent (preferabil)."),
        client_nume: z.string().max(120).optional().describe("Numele clientului/prospectului, dacă nu există în platformă."),
        incarcare: stopInput,
        descarcare: stopInput,
        pret: z.number().positive().max(10_000_000).optional().describe("Prețul oferit (fără TVA)."),
        moneda: z.enum(CURRENCIES).optional().describe("Implicit EUR."),
        tip_transport: z.enum(Object.keys(TRANSPORT_TYPES) as [string, ...string[]]).optional().describe("Implicit road_forwarding."),
        marfa: z.string().max(200).optional().describe("Descriere marfă."),
        greutate_kg: z.number().positive().max(100_000).optional(),
        incarcatura: z.enum(["FTL", "LTL"]).optional(),
        note: z.string().max(2000).optional(),
      },
      write: true,
    },
    async (a) => {
      let clientId: string | undefined;
      let clientName = a.client_nume?.trim();
      if (a.client_id) {
        const c = await store.get<PartnerBase>(a.client_id);
        if (!c || c.kind !== "client") return fail("Clientul ales nu există.");
        clientId = c.id;
        clientName = c.data.name;
      }
      if (!clientName) return fail("Dă un client existent (client_id) sau numele clientului (client_nume).");
      const stop = (kind: Stop["kind"], s: z.infer<typeof stopInput>): Stop | string => {
        const country = s.tara.toUpperCase();
        if (!(country in COUNTRIES)) return `Cod de țară necunoscut: ${s.tara}. Folosește ISO2 (RO, DE, HU …).`;
        return JSON.parse(JSON.stringify({ kind, date: s.data, time: s.ora, address: s.adresa?.trim() || s.oras.trim(), city: s.oras.trim(), country })) as Stop;
      };
      const load = stop("load", a.incarcare);
      const unload = stop("unload", a.descarcare);
      if (typeof load === "string") return fail(load);
      if (typeof unload === "string") return fail(unload);
      if (load.date && unload.date && unload.date < load.date) return fail("Data descărcării este înaintea datei încărcării.");
      const stops = [load, unload];
      const route = routeLabel(stops);
      const data = JSON.parse(
        JSON.stringify({
          date: todayIso(),
          clientId,
          clientName,
          transportType: (a.tip_transport ?? "road_forwarding") as TransportType,
          currency: a.moneda ?? "EUR",
          offeredPrice: a.pret,
          route,
          cargo: [{ load: a.incarcatura ?? "FTL", description: a.marfa, weightKg: a.greutate_kg }],
          stops,
          notes: a.note,
          forwarderId: user.id ?? undefined,
          forwarderName: user.name,
        }),
      ) as QuoteData;
      const number = await nextDocNumber(store, "quote", await defaultSeries(store, "quote"));
      const rec = await store.insert<QuoteData>("quote", { number, status: "available", title: `${number} · ${clientName} · ${route.from} → ${route.to}`, data }, actor);
      return { ok: true, mesaj: `Cotația ${number} a fost creată.`, id: rec.id, numar: number, url: url("quote", rec.id) };
    },
  );
}
