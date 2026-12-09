"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, isIsoDate, num, req, str, type ActionState } from "@/lib/tms/forms";
import { CURRENCIES, QUOTE_STATUS, TRANSPORT_TYPES, routeLabel, type ClientData, type Currency, type LocationData, type QuoteData, type QuoteStatus, type TransportType } from "@/lib/tms/kinds";
import { defaultSeries, nextDocNumber } from "@/lib/tms/settings";
import { fail, indexedRows, parseCargo, parseStops } from "../comenzi/_components/parse";
import { localInputToIso } from "../comenzi/_components/time";

const isStatus = (v: string): v is QuoteStatus => v in QUOTE_STATUS;

function bump(id?: string) {
  revalidatePath("/admin/cotatii");
  if (id) revalidatePath(`/admin/cotatii/${id}`);
}

export async function saveQuote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const existing = id ? await store.get<QuoteData>(id) : null;
    if (id && (!existing || existing.kind !== "quote")) return { error: "Cotația nu există." };

    const fieldErrors: Record<string, string> = {};
    const date = str(fd, "date") ?? "";
    if (!isIsoDate(date)) fieldErrors.date = "Alege data.";
    const transportType = str(fd, "transportType") ?? "";
    if (!(transportType in TRANSPORT_TYPES)) fieldErrors.transportType = "Alege tipul de transport.";
    const status = str(fd, "status") ?? "available";
    if (!isStatus(status)) fieldErrors.status = "Status invalid.";
    const clientId = str(fd, "clientId");
    const clientRec = clientId ? await store.get<ClientData>(clientId) : null;
    if (clientId && clientRec?.kind !== "client") fieldErrors.clientId = "Clientul ales nu există.";
    const clientName = clientRec?.data.name ?? str(fd, "clientName");
    if (!clientName) fieldErrors.clientName = "Alege un client sau scrie numele prospectului.";
    const { stops, save, fieldErrors: stopErrors } = parseStops(fd);
    Object.assign(fieldErrors, stopErrors);
    if (Object.keys(fieldErrors).length) return fail(fieldErrors);
    if (!isStatus(status) || !clientName) return { error: "Date incomplete." };

    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (save[i] && !s.locationId && s.city) {
        const ld = clean<LocationData>({ company: s.company, address: s.address || s.city, city: s.city, postalCode: s.postalCode, country: s.country, contact: s.contact, gps: s.gps });
        const loc = await store.insert<LocationData>("location", { title: ld.company ? `${ld.company} — ${ld.city}` : `${ld.address}, ${ld.city}`, data: ld }, actor);
        s.locationId = loc.id;
      }
    }

    const cur = str(fd, "currency") as Currency | undefined;
    const route = routeLabel(stops);
    const exchanges = indexedRows(fd, "exchanges")
      .map(({ r }) => clean({ date: r.date || undefined, time: r.time || undefined, name: r.name ?? "" }))
      .filter((e) => e.name);
    const form: Partial<QuoteData> = {
      date,
      clientId: clientRec ? clientId : undefined,
      clientName,
      transportType: transportType as TransportType,
      source: str(fd, "source"),
      budget: num(fd, "budget"),
      currency: cur && CURRENCIES.includes(cur) ? cur : "EUR",
      offeredPrice: num(fd, "offeredPrice"),
      forwarderId: str(fd, "forwarderId") ?? existing?.data.forwarderId,
      forwarderName: str(fd, "forwarderName"),
      receivedAt: localInputToIso(str(fd, "receivedAt")),
      route,
      cargo: parseCargo(fd),
      stops,
      exchanges,
      notes: str(fd, "notes"),
    };

    if (existing && id) {
      const title = `${existing.number ?? ""} · ${clientName} · ${route.from} → ${route.to}`;
      await store.update<QuoteData>(id, { status, title, data: form }, actor, existing.status !== status ? { action: "status", message: QUOTE_STATUS[status] } : undefined);
      bump(id);
      return { ok: true, message: "Cotația a fost salvată.", redirectTo: `/admin/cotatii/${id}` };
    }
    const number = await nextDocNumber(store, "quote", await defaultSeries(store, "quote"));
    const data = JSON.parse(JSON.stringify({ ...form, leadId: str(fd, "leadId") })) as QuoteData;
    const rec = await store.insert<QuoteData>("quote", { number, status, title: `${number} · ${clientName} · ${route.from} → ${route.to}`, data }, actor);
    bump(rec.id);
    return { ok: true, message: `Cotația ${number} a fost adăugată.`, redirectTo: `/admin/cotatii/${rec.id}` };
  });
}

export async function setQuoteStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const status = req(fd, "status");
    if (!isStatus(status)) return { error: "Status invalid." };
    const q = await store.get<QuoteData>(id);
    if (!q || q.kind !== "quote") return { error: "Cotația nu există." };
    if (q.status === status) return { ok: true };
    await store.update<QuoteData>(id, { status }, actor, { action: "status", message: QUOTE_STATUS[status] });
    bump(id);
    return { ok: true, message: `Status: ${QUOTE_STATUS[status]}` };
  });
}

export async function markQuoteLost(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const reason = str(fd, "reason");
    if (!reason) return fail({ reason: "Scrie motivul." });
    await store.update<QuoteData>(id, { status: "lost", data: { lostReason: reason } }, actor, { action: "status", message: `Pierdută: ${reason}` });
    bump(id);
    return { ok: true, message: "Cotația a fost marcată ca pierdută." };
  });
}

export async function archiveQuote(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    bump();
    return { ok: true, redirectTo: "/admin/cotatii" };
  });
}

export async function addQuoteNote(_prev: ActionState, fd: FormData): Promise<ActionState> {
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
