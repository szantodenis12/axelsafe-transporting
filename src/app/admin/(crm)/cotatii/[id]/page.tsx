import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArrowLeft, MessageCircle, Pencil, Mail, Truck } from "lucide-react";
import { DescList, EventLog, Money, Notice, PageHeader, Panel, StatusBadge, Field } from "@/components/admin/kit";
import { ActionButton, ActionForm, AutoSubmitSelect, CopyText, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { QUOTE_STATUS, TRANSPORT_TYPES, type OrderData, type QuoteData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { cargoLine, stopAddress, stopWhen } from "../../comenzi/_components/texts";
import { addQuoteNote, archiveQuote, markQuoteLost, setQuoteStatus } from "../actions";

export const metadata: Metadata = { title: "Cotație" };

function offerText(number: string | undefined, q: QuoteData): string {
  const lines = [`Bună ziua${q.clientName ? `, ${q.clientName}` : ""},`, "", `Vă transmitem oferta noastră de transport${number ? ` (${number})` : ""}:`, `Rută: ${q.route?.from ?? "—"} → ${q.route?.to ?? "—"}`];
  for (const s of q.stops) {
    const when = stopWhen(s);
    lines.push(`${s.kind === "load" ? "Încărcare" : "Descărcare"}: ${[when, stopAddress(s)].filter(Boolean).join(", ")}`);
  }
  if (q.cargo.length) lines.push(`Marfă: ${q.cargo.map(cargoLine).join(" | ")}`);
  lines.push(q.offeredPrice != null ? `Preț: ${fmtMoney(q.offeredPrice, q.currency)} + TVA` : "Preț: la cerere");
  lines.push("", "Oferta este valabilă 24 de ore și sub rezerva disponibilității vehiculului. Așteptăm confirmarea dumneavoastră.", "", "Cu stimă,", "AXEL SAFE TRANSPORTING");
  return lines.join("\n");
}

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { store } = await tms();
  const rec = await store.get<QuoteData>(id);
  if (!rec || rec.kind !== "quote") notFound();
  const q = rec.data;
  const [events, order] = await Promise.all([store.events(id), q.orderId ? store.get<OrderData>(q.orderId) : null]);
  const text = offerText(rec.number, q);
  const open = rec.status !== "ordered" && rec.status !== "cancelled";

  return (
    <>
      <PageHeader
        title={rec.number ?? "Cotație"}
        badge={<StatusBadge kind="quote" status={rec.status} />}
        subtitle={`${q.clientName ?? "—"} · ${q.route?.from ?? "—"} → ${q.route?.to ?? "—"}`}
        crumbs={[{ href: "/admin/cotatii", label: "Cotații" }, { label: rec.number ?? "Cotație" }]}
        actions={
          <>
            <Link href="/admin/cotatii" className="a-btn">
              <ArrowLeft size={15} /> Înapoi
            </Link>
            <ActionForm action={setQuoteStatus} className="contents">
              <input type="hidden" name="id" value={id} />
              <AutoSubmitSelect name="status" defaultValue={rec.status} aria-label="Status cotație" className="a-select w-auto min-w-[150px]">
                {Object.entries(QUOTE_STATUS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </AutoSubmitSelect>
            </ActionForm>
            {open ? (
              <Link href={`/admin/comenzi/noua?quoteId=${id}`} className="a-btn a-btn-primary">
                <Truck size={15} /> Transformă în comandă
              </Link>
            ) : null}
            <Link href={`/admin/cotatii/${id}/editare`} className="a-btn">
              <Pencil size={15} /> Editare
            </Link>
            <ActionButton action={archiveQuote} fields={{ id }} confirm="Arhivezi cotația?" className="a-btn a-btn-danger">
              <Archive size={15} /> Arhivare
            </ActionButton>
          </>
        }
      />

      {q.orderId ? (
        <div className="mb-6">
          <Notice tone="green" title="Comandă emisă">
            Din această cotație a fost emisă comanda{" "}
            <Link href={`/admin/comenzi/${q.orderId}`} className="underline">
              {order?.number ?? "vezi comanda"}
            </Link>
            .
          </Notice>
        </div>
      ) : null}
      {rec.status === "lost" && q.lostReason ? (
        <div className="mb-6">
          <Notice tone="red" title="Pierdută">
            {q.lostReason}
          </Notice>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <Panel title="Informații generale">
            <DescList
              items={[
                { label: "Dată", value: fmtDate(q.date) },
                { label: "Client", value: q.clientId ? <Link href={`/admin/clienti/${q.clientId}`} className="row-link">{q.clientName}</Link> : q.clientName ? `${q.clientName} (prospect)` : undefined },
                { label: "Tip transport", value: TRANSPORT_TYPES[q.transportType] },
                { label: "Sursă", value: q.source },
                { label: "Buget client", value: q.budget != null ? <Money value={q.budget} currency={q.currency} /> : undefined },
                { label: "Preț ofertat", value: q.offeredPrice != null ? <Money value={q.offeredPrice} currency={q.currency} /> : undefined },
                { label: "Forwarder", value: q.forwarderName },
                { label: "Primită", value: q.receivedAt ? new Date(q.receivedAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest", dateStyle: "short", timeStyle: "short" }) : undefined },
                { label: "Cerere de pe site", value: q.leadId ? <Link href={`/admin/leads/${q.leadId}`} className="row-link">Vezi cererea</Link> : undefined },
              ]}
            />
          </Panel>
          <Panel title="Informații marfă">
            {q.cargo.length ? (
              <ul className="space-y-2 text-[0.875rem]">
                {q.cargo.map((c, i) => (
                  <li key={i}>
                    <span className="a-label mr-2">#{i + 1}</span>
                    {cargoLine(c) || "—"}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.875rem] text-ink-3">Nicio marfă completată.</p>
            )}
          </Panel>
          <Panel title="Locații">
            <ol className="space-y-3 text-[0.875rem]">
              {q.stops.map((s, i) => (
                <li key={i} className="rounded-xl border border-line p-3">
                  <p className="font-medium text-ink">
                    {s.kind === "load" ? "Încărcare" : "Descărcare"} · {s.company || s.city}
                  </p>
                  <p className="text-ink-2">{stopAddress(s)}</p>
                  {stopWhen(s) ? <p className="tabular text-ink-3">{stopWhen(s)}</p> : null}
                  {s.reference ? <p className="text-ink-3">Referință: {s.reference}</p> : null}
                </li>
              ))}
            </ol>
          </Panel>
          {q.exchanges?.length ? (
            <Panel title="Schimburi de mesaje">
              <ul className="space-y-1.5 text-[0.875rem]">
                {q.exchanges.map((e, i) => (
                  <li key={i}>
                    <span className="tabular text-ink-3">{[e.date ? fmtDate(e.date) : "", e.time].filter(Boolean).join(" ")}</span> {e.name}
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {q.notes ? (
            <Panel title="Note">
              <p className="whitespace-pre-wrap text-[0.875rem]">{q.notes}</p>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-6">
          <Panel title="Text ofertă" subtitle="Copiază-l în e-mail sau WhatsApp.">
            <textarea readOnly value={text} className="a-textarea font-mono text-[0.8125rem]" rows={12} aria-label="Text ofertă" />
            <div className="mt-3 flex flex-wrap gap-2">
              <CopyText text={text} label="Copiază textul" />
              <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm">
                <MessageCircle size={14} /> WhatsApp
              </a>
              <a href={`mailto:?subject=${encodeURIComponent(`Ofertă transport ${rec.number ?? ""}`)}&body=${encodeURIComponent(text)}`} className="a-btn a-btn-sm">
                <Mail size={14} /> E-mail
              </a>
            </div>
          </Panel>

          {rec.status !== "lost" && rec.status !== "ordered" ? (
            <Panel title="Marchează ca pierdută">
              <ActionForm action={markQuoteLost} className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <Field label="Motivul" name="reason">
                  <textarea id="reason" name="reason" className="a-textarea" rows={2} placeholder="Ex.: preț prea mare, a ales alt transportator…" />
                  <FieldError name="reason" />
                </Field>
                <SubmitButton className="a-btn a-btn-danger a-btn-sm">Pierdută</SubmitButton>
              </ActionForm>
            </Panel>
          ) : null}

          <Panel title="Adaugă notă">
            <ActionForm action={addQuoteNote} resetOnSuccess className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <textarea name="note" aria-label="Notă" className="a-textarea" rows={2} />
              <FieldError name="note" />
              <SubmitButton className="a-btn a-btn-sm a-btn-primary">Adaugă nota</SubmitButton>
            </ActionForm>
          </Panel>
          <Panel title="Istoric">
            <EventLog events={events} fieldLabels={{ clientName: "Client", offeredPrice: "Preț ofertat", budget: "Buget", stops: "Locații", cargo: "Marfă", notes: "Note", lostReason: "Motiv pierdere", orderId: "Comandă" }} />
          </Panel>
        </div>
      </div>
    </>
  );
}
