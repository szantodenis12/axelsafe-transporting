import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/kit";
import { getLeadRepository } from "@/lib/leads/repository";
import type { QuoteLead } from "@/lib/leads/types";
import { TRANSPORT_TYPES, today, type OrderData, type PartyTerms, type TransportType } from "@/lib/tms/kinds";
import { defaultSeries, getCompany } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { OrderForm } from "../_components/OrderForm";
import { loadFormOptions } from "../_components/options";
import { weightFromText } from "../_components/parse";
import { blankCargo, blankStop, blankTerms } from "../_components/shared";
import type { QuoteData } from "@/lib/tms/kinds";

export const metadata: Metadata = { title: "Adaugă comandă" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewOrderPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store, user } = await tms();
  const [options, series, company] = await Promise.all([loadFormOptions(store, "order"), defaultSeries(store, "order"), getCompany(store)]);
  const vat = company.defaultVatKey === "S11" ? 11 : 21;
  const seriesType = options.series.find((s) => s.name === series)?.transportType;
  const baseType: TransportType = seriesType && seriesType in TRANSPORT_TYPES ? (seriesType as TransportType) : "road_forwarding";

  let initial: OrderData = {
    date: today(),
    series,
    transportType: baseType,
    forwarderId: user.id ?? undefined,
    forwarderName: user.name,
    client: { ...blankTerms(), vatRate: vat, paymentTermDays: company.defaultPaymentTermDays ?? 30 },
    carrier: { ...blankTerms(), vatRate: vat },
    vehicle: {},
    cargo: [blankCargo()],
    stops: [blankStop("load"), blankStop("unload")],
  };
  const link: { quoteId?: string; leadId?: string; parentOrderId?: string } = {};
  let heading = "Adaugă comandă";
  let subtitle: string | undefined;

  const quoteId = one(sp.quoteId);
  const dupId = one(sp.duplicate);
  const leadId = one(sp.leadId);

  if (quoteId) {
    const q = await store.get<QuoteData>(quoteId);
    if (!q || q.kind !== "quote") notFound();
    const c = q.data.clientId ? options.clients.find((x) => x.id === q.data.clientId) : undefined;
    const client: PartyTerms = {
      ...initial.client,
      partnerId: c?.id,
      contactName: c?.contacts[0]?.name,
      price: q.data.offeredPrice ?? q.data.budget,
      currency: q.data.offeredPrice != null || q.data.budget != null ? q.data.currency : (c?.currency ?? initial.client.currency),
      ...(c ? { vatRate: c.vatRate ?? vat, paymentTermDays: c.paymentTermDays ?? initial.client.paymentTermDays, paymentMode: c.paymentMode } : {}),
    };
    initial = { ...initial, transportType: q.data.transportType, forwarderName: q.data.forwarderName ?? initial.forwarderName, client, cargo: q.data.cargo.length ? q.data.cargo : initial.cargo, stops: q.data.stops.length ? q.data.stops.map((s) => ({ ...s, doneAt: undefined })) : initial.stops, quoteId };
    link.quoteId = quoteId;
    heading = "Comandă din cotație";
    subtitle = `Pornită din cotația ${q.number ?? ""}${!c && q.data.clientName ? ` · client: ${q.data.clientName} (alege-l din listă sau adaugă-l la Clienți)` : ""}.`;
  } else if (dupId) {
    const o = await store.get<OrderData>(dupId);
    if (!o || o.kind !== "order") notFound();
    const d = o.data;
    initial = {
      ...d,
      date: today(),
      series,
      transportType: d.transportType,
      forwarderId: user.id ?? undefined,
      forwarderName: user.name,
      clientRef: undefined,
      stops: d.stops.map((s) => ({ ...s, date: undefined, dateTo: undefined, time: undefined, timeTo: undefined, doneAt: undefined })),
      extraCosts: undefined,
      trip: undefined,
      uit: undefined,
      files: undefined,
      invoiceIds: undefined,
      carrierInvoiceIds: undefined,
      loadedAt: undefined,
      unloadedAt: undefined,
      doneAt: undefined,
      quoteId: undefined,
      leadId: undefined,
      parentOrderId: undefined,
    };
    heading = "Multiplicare comandă";
    subtitle = `Copie după ${o.number ?? "comandă"}. Completează datele noi și salvează.`;
  } else if (leadId) {
    const repo = await getLeadRepository();
    const res = repo ? await repo.get(leadId) : null;
    if (res && res.lead.type === "quote") {
      const lead: QuoteLead = res.lead;
      const d = lead.details;
      const name = (lead.companyName ?? lead.contactPerson).toLowerCase();
      const c = options.clients.find((x) => x.name.toLowerCase() === name);
      const load = { ...blankStop("load"), city: d.pickupLocation, date: d.pickupDate };
      const unload = { ...blankStop("unload"), city: d.deliveryLocation, date: d.deliveryDate };
      initial = {
        ...initial,
        client: { ...initial.client, partnerId: c?.id, contactName: c?.contacts[0]?.name },
        cargo: [{ ...blankCargo(), description: d.cargoDescription, weightKg: weightFromText(d.weight) }],
        stops: [load, unload],
        notes: [`Cerere de pe site: ${lead.companyName ?? ""} ${lead.contactPerson}`.trim(), lead.phone, lead.email, d.additional].filter(Boolean).join(" · "),
        leadId,
      };
      link.leadId = leadId;
      heading = "Comandă din cerere de pe site";
      subtitle = `${lead.companyName ?? lead.contactPerson}${c ? "" : " — clientul nu există încă la Clienți, alege-l manual."}`;
    }
  }

  return (
    <>
      <PageHeader title={heading} subtitle={subtitle} crumbs={[{ href: "/admin/comenzi", label: "Comenzi" }, { label: "Adaugă" }]} />
      <OrderForm status="pending" initial={initial} options={options} forwarderId={user.id ?? undefined} link={link} cancelHref="/admin/comenzi" />
    </>
  );
}
