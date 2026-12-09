import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/kit";
import { getLeadRepository } from "@/lib/leads/repository";
import { today, type QuoteData } from "@/lib/tms/kinds";
import { defaultSeries, peekDocNumber } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { loadFormOptions } from "../../comenzi/_components/options";
import { weightFromText } from "../../comenzi/_components/parse";
import { blankCargo, blankStop } from "../../comenzi/_components/shared";
import { QuoteForm } from "../QuoteForm";

export const metadata: Metadata = { title: "Adaugă cotație" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewQuotePage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store, user } = await tms();
  const [options, numberPreview] = await Promise.all([loadFormOptions(store, "quote"), defaultSeries(store, "quote").then((s) => peekDocNumber(store, "quote", s))]);
  let initial: QuoteData = {
    date: today(),
    transportType: "road_forwarding",
    currency: "EUR",
    forwarderId: user.id ?? undefined,
    forwarderName: user.name,
    receivedAt: new Date().toISOString(),
    cargo: [blankCargo()],
    stops: [blankStop("load"), blankStop("unload")],
  };
  let leadId: string | undefined;
  let subtitle: string | undefined;
  const lid = one(sp.leadId);
  if (lid) {
    const repo = await getLeadRepository();
    const res = repo ? await repo.get(lid) : null;
    if (res && res.lead.type === "quote") {
      const { lead } = res;
      const d = lead.details;
      const name = (lead.companyName ?? lead.contactPerson).toLowerCase();
      const c = options.clients.find((x) => x.name.toLowerCase() === name);
      initial = {
        ...initial,
        clientId: c?.id,
        clientName: lead.companyName ?? lead.contactPerson,
        source: "Site",
        receivedAt: lead.createdAt,
        cargo: [{ ...blankCargo(), description: d.cargoDescription, weightKg: weightFromText(d.weight) }],
        stops: [{ ...blankStop("load"), city: d.pickupLocation, date: d.pickupDate }, { ...blankStop("unload"), city: d.deliveryLocation, date: d.deliveryDate }],
        notes: [lead.contactPerson, lead.phone, lead.email, d.additional].filter(Boolean).join(" · "),
      };
      leadId = lid;
      subtitle = `Pornită din cererea de pe site a ${lead.companyName ?? lead.contactPerson}.`;
    }
  }
  return (
    <>
      <PageHeader title="Adaugă cotație" subtitle={subtitle} crumbs={[{ href: "/admin/cotatii", label: "Cotații" }, { label: "Adaugă" }]} />
      <QuoteForm status="available" initial={initial} options={options} numberPreview={numberPreview} forwarderId={user.id ?? undefined} leadId={leadId} cancelHref="/admin/cotatii" />
    </>
  );
}
