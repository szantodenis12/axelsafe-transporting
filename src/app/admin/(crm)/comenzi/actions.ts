"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, int, isIsoDate, num, req, str, type ActionState } from "@/lib/tms/forms";
import {
  CURRENCIES,
  ORDER_DOC_TYPES,
  ORDER_STATUS,
  TRANSPORT_TYPES,
  routeLabel,
  today,
  type CarrierData,
  type ClientData,
  type Currency,
  type ExtraCost,
  type LocationData,
  type OrderData,
  type OrderDocType,
  type OrderFile,
  type OrderStatus,
  type QuoteData,
  type TransportType,
} from "@/lib/tms/kinds";
import { defaultSeries, nextDocNumber, seriesFor } from "@/lib/tms/settings";
import { assertUnlocked } from "@/lib/tms/lock";
import { fail, parseCargo, parseStops, parseTerms } from "./_components/parse";
import { blankTerms } from "./_components/shared";
import { stampsFor } from "./_components/status";
import { localInputToIso } from "./_components/time";

const isStatus = (v: string): v is OrderStatus => v in ORDER_STATUS;
const isType = (v: string | undefined): v is TransportType => !!v && v in TRANSPORT_TYPES;

function bump(id?: string) {
  revalidatePath("/admin/comenzi");
  if (id) revalidatePath(`/admin/comenzi/${id}`);
}

/** Create / update an order (form: new, edit, duplicate, from quote / lead). */
export async function saveOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = str(fd, "id");
    const existing = id ? await store.get<OrderData>(id) : null;
    if (id && (!existing || existing.kind !== "order")) return { error: "Comanda nu există." };
    if (existing) assertUnlocked(user, "order", existing);

    const fieldErrors: Record<string, string> = {};
    const date = str(fd, "date") ?? "";
    if (!isIsoDate(date)) fieldErrors.date = "Alege data comenzii.";
    const transportType = str(fd, "transportType");
    if (!isType(transportType)) fieldErrors.transportType = "Alege tipul de transport.";
    const own = transportType === "road_own_fleet";

    const client = parseTerms(fd, "client");
    const carrier = own ? blankTerms() : parseTerms(fd, "carrier");
    if (!client.partnerId) fieldErrors["client.partnerId"] = "Alege clientul.";
    if (client.price == null || client.price < 0) fieldErrors["client.price"] = "Completează prețul total.";
    if (!CURRENCIES.includes(client.currency)) fieldErrors["client.currency"] = "Alege moneda.";

    const { stops, save, fieldErrors: stopErrors } = parseStops(fd);
    Object.assign(fieldErrors, stopErrors);

    const clientRec = client.partnerId ? await store.get<ClientData>(client.partnerId) : null;
    if (client.partnerId && clientRec?.kind !== "client") fieldErrors["client.partnerId"] = "Clientul ales nu există.";
    const carrierRec = carrier.partnerId ? await store.get<CarrierData>(carrier.partnerId) : null;
    if (carrier.partnerId && carrierRec?.kind !== "carrier") fieldErrors["carrier.partnerId"] = "Transportatorul ales nu există.";
    if (carrierRec?.data.blocked && carrier.partnerId !== existing?.data.carrierId) fieldErrors["carrier.partnerId"] = "Transportatorul este blocat.";

    if (Object.keys(fieldErrors).length) return fail(fieldErrors);
    if (!isType(transportType) || !clientRec) return { error: "Date incomplete." };

    // save new locations
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (save[i] && !s.locationId && s.city) {
        const ld: LocationData = clean<LocationData>({ company: s.company, address: s.address || s.city, city: s.city, postalCode: s.postalCode, country: s.country, contact: s.contact, gps: s.gps });
        const loc = await store.insert<LocationData>("location", { title: ld.company ? `${ld.company} — ${ld.city}` : `${ld.address}, ${ld.city}`, data: ld }, actor);
        s.locationId = loc.id;
      }
    }

    const series = str(fd, "series") ?? existing?.data.series ?? (await defaultSeries(store, "order"));
    const status = str(fd, "status") ?? existing?.status ?? "pending";
    if (!isStatus(status)) return { error: "Status invalid." };
    const route = routeLabel(stops);
    const vehicle = clean<OrderData["vehicle"]>({
      truckType: str(fd, "vehicle.truckType"),
      plate: str(fd, "vehicle.plate"),
      trailerPlate: str(fd, "vehicle.trailerPlate"),
      vehicleId: str(fd, "vehicle.vehicleId"),
      driverName: str(fd, "vehicle.driverName"),
      driverPhone: str(fd, "vehicle.driverPhone"),
      notes: str(fd, "vehicle.notes"),
    });
    const form: Partial<OrderData> = {
      date,
      series,
      clientId: client.partnerId,
      carrierId: own ? undefined : carrier.partnerId,
      transportType,
      clientRef: str(fd, "clientRef"),
      forwarderId: str(fd, "forwarderId") ?? existing?.data.forwarderId,
      forwarderName: str(fd, "forwarderName"),
      client,
      carrier,
      vehicle,
      routeId: str(fd, "routeId"),
      route: { ...existing?.data.route, from: route.from, to: route.to, km: (() => { const km = num(fd, "route.km"); return km != null && km > 0 ? Math.round(km) : undefined; })() },
      cargo: parseCargo(fd),
      stops,
      notes: str(fd, "notes"),
      ...stampsFor(status, existing?.data),
    };

    if (existing && id) {
      const title = `${existing.number ?? series} · ${clientRec.data.name} · ${route.from} → ${route.to}`;
      await store.update<OrderData>(id, { status, title, data: form }, actor, existing.status !== status ? { action: "status", message: ORDER_STATUS[status] } : undefined);
      bump(id);
      return { ok: true, message: "Comanda a fost salvată.", redirectTo: `/admin/comenzi/${id}` };
    }

    const quoteId = str(fd, "quoteId");
    const quote = quoteId ? await store.get<QuoteData>(quoteId) : null;
    const number = await nextDocNumber(store, "order", series);
    const title = `${number} · ${clientRec.data.name} · ${route.from} → ${route.to}`;
    const data = { ...form, quoteId: quote ? quoteId : undefined, leadId: str(fd, "leadId") ?? quote?.data.leadId, parentOrderId: str(fd, "parentOrderId") } as OrderData;
    const rec = await store.insert<OrderData>("order", { number, status, title, data: JSON.parse(JSON.stringify(data)) as OrderData }, actor);
    if (quote && quoteId && quote.kind === "quote") {
      await store.update<QuoteData>(quoteId, { status: "ordered", data: { orderId: rec.id } }, actor, { action: "status", message: `Comandă emisă: ${number}` });
      revalidatePath("/admin/cotatii");
      revalidatePath(`/admin/cotatii/${quoteId}`);
    }
    bump(rec.id);
    return { ok: true, message: `Comanda ${number} a fost adăugată.`, redirectTo: `/admin/comenzi/${rec.id}` };
  });
}

export async function setOrderStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const status = req(fd, "status");
    if (!isStatus(status)) return { error: "Status invalid." };
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o); // moving away from "Finalizată" is owner-only
    if (o.status === status) return { ok: true };
    await store.update<OrderData>(id, { status, data: stampsFor(status, o.data) }, actor, { action: "status", message: ORDER_STATUS[status] });
    bump(id);
    return { ok: true, message: `Status: ${ORDER_STATUS[status]}` };
  });
}

export async function archiveOrder(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const rec = await store.get<OrderData>(req(fd, "id"));
    if (!rec || rec.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", rec);
    await store.update(rec.id, { archived: true }, actor);
    bump();
    return { ok: true, redirectTo: "/admin/comenzi" };
  });
}

/** "Generează transbordare": child order with the same cargo + stops. */
export async function createTransshipment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const parentId = req(fd, "id");
    const p = await store.get<OrderData>(parentId);
    if (!p || p.kind !== "order") return { error: "Comanda nu există." };
    const list = await seriesFor(store, "order");
    const series = list.find((s) => s.transportType === "road_transshipment")?.name ?? p.data.series;
    const number = await nextDocNumber(store, "order", series);
    const stops = p.data.stops.map((s) => {
      const { doneAt: _d, ...rest } = s;
      void _d;
      return rest;
    });
    const data: OrderData = JSON.parse(
      JSON.stringify({
        date: today(),
        series,
        clientId: p.data.clientId,
        transportType: "road_transshipment",
        clientRef: p.data.clientRef,
        forwarderId: p.data.forwarderId,
        forwarderName: p.data.forwarderName,
        client: { ...p.data.client, price: undefined },
        carrier: blankTerms(),
        vehicle: {},
        route: p.data.route,
        cargo: p.data.cargo,
        stops,
        parentOrderId: parentId,
      } satisfies OrderData),
    );
    const rec = await store.insert<OrderData>("order", { number, status: "pending", title: `${number} · transbordare din ${p.number ?? ""} · ${p.data.route?.from ?? ""} → ${p.data.route?.to ?? ""}`, data }, actor);
    await store.addEvent(parentId, "note", `A fost generată comanda de transbordare ${number}.`, actor);
    bump(parentId);
    return { ok: true, redirectTo: `/admin/comenzi/${rec.id}/editare` };
  });
}

/* ───────────────────────── detail-page mutations ───────────────────────── */

export async function addExtraCost(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o);
    const amount = num(fd, "amount");
    const date = str(fd, "date") ?? "";
    const fieldErrors: Record<string, string> = {};
    if (!isIsoDate(date)) fieldErrors.date = "Alege data.";
    if (amount == null || amount === 0) fieldErrors.amount = "Completează suma.";
    if (Object.keys(fieldErrors).length) return fail(fieldErrors);
    const category = str(fd, "category");
    const currency = str(fd, "currency") as Currency | undefined;
    const cost: ExtraCost = {
      id: crypto.randomUUID(),
      date,
      side: str(fd, "side") === "carrier" ? "carrier" : "client",
      category: category === "Dislocare" || category === "Taxe de drum" || category === "Staționare" ? category : "Altele",
      amount: amount ?? 0,
      vatRate: num(fd, "vatRate") ?? 0,
      currency: currency && CURRENCIES.includes(currency) ? currency : o.data.client.currency,
      note: str(fd, "note"),
    };
    await store.update<OrderData>(id, { data: { extraCosts: [...(o.data.extraCosts ?? []), cost] } }, actor, { action: "updated", message: `Cost adițional: ${cost.amount} ${cost.currency} (${cost.side === "client" ? "client" : "transportator"})` });
    bump(id);
    return { ok: true, message: "Costul a fost adăugat." };
  });
}

export async function removeExtraCost(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o);
    await store.update<OrderData>(id, { data: { extraCosts: (o.data.extraCosts ?? []).filter((c) => c.id !== req(fd, "costId")) } }, actor, { action: "updated", message: "Cost adițional șters" });
    bump(id);
    return { ok: true };
  });
}

export async function saveTrip(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o);
    const trip = clean<NonNullable<OrderData["trip"]>>({
      ...o.data.trip,
      startAt: localInputToIso(str(fd, "startAt")),
      arrivedLoadingAt: localInputToIso(str(fd, "arrivedLoadingAt")),
      endAt: localInputToIso(str(fd, "endAt")),
      kmTotal: int(fd, "kmTotal"),
      kmEmpty: int(fd, "kmEmpty"),
      kmLoaded: int(fd, "kmLoaded"),
    });
    await store.update<OrderData>(id, { data: { trip } }, actor, { action: "updated", message: "Timpii cursei actualizați" });
    bump(id);
    return { ok: true, message: "Timpii au fost salvați." };
  });
}

/** Toggle "efectuat" on a stop (index into data.stops). */
export async function toggleStopDone(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const index = int(fd, "index") ?? -1;
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order" || !o.data.stops[index]) return { error: "Locația nu există." };
    assertUnlocked(user, "order", o);
    const stops = o.data.stops.map((s, i) => (i === index ? { ...s, doneAt: s.doneAt ? undefined : new Date().toISOString() } : s));
    const s = stops[index];
    await store.update<OrderData>(id, { data: { stops } }, actor, { action: "updated", message: `${s.kind === "load" ? "Încărcare" : "Descărcare"} ${s.city}: ${s.doneAt ? "efectuată" : "anulat efectuat"}` });
    bump(id);
    return { ok: true };
  });
}

const FILE_RE = /\.(pdf|jpe?g|png|webp|heic|xml)$/i;

export async function uploadOrderDoc(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o);
    const docType = req(fd, "docType") as OrderDocType;
    const file = fd.get("file");
    if (!(docType in ORDER_DOC_TYPES)) return fail({ docType: "Alege tipul documentului." });
    if (!(file instanceof File) || file.size === 0) return fail({ file: "Alege un fișier." });
    if (file.size > 20 * 1024 * 1024) return fail({ file: "Fișierul depășește 20 MB." });
    if (!FILE_RE.test(file.name)) return fail({ file: "Sunt acceptate pdf, jpg, png, webp, heic, xml." });
    const path = await store.uploadFile(id, { name: file.name, type: file.type || "application/octet-stream", bytes: new Uint8Array(await file.arrayBuffer()) });
    const entry: OrderFile = { path, name: file.name, docType, size: file.size, uploadedAt: new Date().toISOString(), uploadedBy: user.name };
    await store.update<OrderData>(id, { data: { files: [...(o.data.files ?? []), entry] } }, actor, { action: "file", message: `${ORDER_DOC_TYPES[docType]}: ${file.name}` });
    bump(id);
    return { ok: true, message: "Documentul a fost încărcat." };
  });
}

export async function deleteOrderDoc(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const path = req(fd, "path");
    const o = await store.get<OrderData>(id);
    if (!o || o.kind !== "order") return { error: "Comanda nu există." };
    assertUnlocked(user, "order", o);
    const f = (o.data.files ?? []).find((x) => x.path === path);
    if (!f) return { error: "Documentul nu există." };
    await store.deleteFile(path).catch(() => undefined);
    await store.update<OrderData>(id, { data: { files: (o.data.files ?? []).filter((x) => x.path !== path) } }, actor, { action: "file", message: `Șters: ${f.name}` });
    bump(id);
    return { ok: true };
  });
}

export async function addOrderNote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const text = str(fd, "note");
    if (!text) return fail({ note: "Scrie nota." });
    await store.addEvent(id, "note", text, actor);
    bump(id);
    return { ok: true, message: "Nota a fost adăugată." };
  });
}

