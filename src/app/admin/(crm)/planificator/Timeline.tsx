import Link from "next/link";
import { ChevronLeft, ChevronRight, CornerDownRight } from "lucide-react";
import { Badge, EmptyState, Panel, qs } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { addDays, type CarrierData, type OrderData, type QuoteData, type VehicleData } from "@/lib/tms/kinds";
import { stopTime } from "@/lib/tms/order-map";
import { fmtSpan, freeIntervals, returnCandidates, suggestReturns, truckBars, type Free, type Suggestion } from "@/lib/tms/planner";
import { statusOf } from "@/lib/tms/status";
import type { TmsRecord } from "@/lib/tms/types";
import { normPlate } from "../flota/shared";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DAYS = ["Lun", "Mar", "Mie", "Joi", "Vin", "Sâm", "Dum"];
const DAY_PX = 64;
const LABEL_PX = 128;
const LANE_PX = 32;

const dow = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
const mondayOf = (iso: string) => addDays(iso, -dow(iso));
const fmtDt = (ms: number) => {
  const t = new Date(ms).toLocaleString("sv-SE", { timeZone: "Europe/Bucharest" });
  return `${t.slice(8, 10)}.${t.slice(5, 7)} ${t.slice(11, 16)}`;
};
const placeOf = (s?: { city?: string; country?: string }) => (s ? [s.city, s.country && s.country !== "RO" ? `(${s.country})` : ""].filter(Boolean).join(" ") : "");

export function Timeline({ sp, orders, vehicles, carriers, quotes, todayIso, now }: { sp: SP; orders: TmsRecord<OrderData>[]; vehicles: TmsRecord<VehicleData>[]; carriers: TmsRecord<CarrierData>[]; quotes: TmsRecord<QuoteData>[]; todayIso: string; now: number }) {
  const days = one(sp.days) === "7" ? 7 : 14;
  const fromParam = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.from)) ? one(sp.from) : "";
  const start = fromParam || mondayOf(todayIso);
  const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
  const rangeStart = stopTime({ date: start }) ?? 0;
  const rangeEnd = stopTime({ date: addDays(start, days) }) ?? rangeStart + days * 86_400_000;
  const span = rangeEnd - rangeStart;
  const pct = (ms: number) => ((Math.min(rangeEnd, Math.max(rangeStart, ms)) - rangeStart) / span) * 100;

  const ownIds = new Set(carriers.filter((c) => c.data.isOwnCompany).map((c) => c.id));
  const trucks = vehicles
    .filter((v) => v.data.status === "active" && (!v.data.ownerId || ownIds.has(v.data.ownerId) || ownIds.size === 0))
    .sort((a, b) => a.data.plate.localeCompare(b.data.plate));

  const live = orders.filter((o) => o.status !== "cancelled");
  const cands = returnCandidates(quotes, live);
  const link = (over: Record<string, string | undefined>) => `/admin/planificator${qs(sp, over)}`;
  const prev = addDays(start, -days);
  const next = addDays(start, days);

  const rows = trucks.map((v) => {
    const plate = normPlate(v.data.plate);
    const mine = live.filter((o) => {
      const veh = o.data.vehicle;
      return !!veh && (veh.vehicleId === v.id || (!!plate && normPlate(veh.plate) === plate));
    });
    const bars = truckBars(mine);
    const visible = bars.filter((b) => b.end > rangeStart && b.start < rangeEnd);
    const lanes = Math.max(1, ...visible.map((b) => b.lane + 1));
    const frees = freeIntervals(bars, Math.max(rangeStart, now), rangeEnd);
    const sugg = frees.map((f) => ({ free: f, items: suggestReturns(f, cands) }));
    return { v, visible, lanes, frees: sugg };
  });
  const retur = rows.flatMap((r) => r.frees.filter((f) => f.items.length).map((f) => ({ v: r.v, ...f })));
  const todayLeft = now >= rangeStart && now <= rangeEnd ? pct(now) : null;
  const gridBg = { backgroundImage: "linear-gradient(to right, var(--color-line) 1px, transparent 1px)", backgroundSize: `${100 / days}% 100%` };

  return (
    <div className="space-y-6">
      <Panel
        flush
        title="Camioane în timp"
        subtitle={`${fmtDate(start)} – ${fmtDate(addDays(start, days - 1))} · ${trucks.length} camioane proprii`}
        actions={
          <>
            <Link href={link({ from: prev })} className="a-btn a-btn-sm a-btn-icon" aria-label="Perioada anterioară">
              <ChevronLeft size={15} />
            </Link>
            <Link href={link({ from: undefined })} className="a-btn a-btn-sm">
              Azi
            </Link>
            <Link href={link({ from: next })} className="a-btn a-btn-sm a-btn-icon" aria-label="Perioada următoare">
              <ChevronRight size={15} />
            </Link>
            <span className="inline-flex overflow-hidden rounded-lg border border-line">
              {[7, 14].map((n) => (
                <Link key={n} href={link({ days: n === 14 ? undefined : String(n) })} className={`px-2.5 py-1 text-[0.8125rem] ${days === n ? "bg-[var(--a-hover)] font-medium text-ink" : "text-ink-3 hover:text-ink"}`} aria-current={days === n ? "true" : undefined}>
                  {n} zile
                </Link>
              ))}
            </span>
          </>
        }
      >
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 border-b border-line px-5 py-2.5 text-[0.8125rem] text-ink-3">
          <Badge tone="blue">În desfășurare</Badge>
          <Badge tone="amber">În așteptare</Badge>
          <Badge tone="violet">Încărcată</Badge>
          <Badge tone="teal">Descărcată</Badge>
          <Badge tone="green">Finalizată</Badge>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-6 rounded border border-dashed border-line-strong" /> Liber
          </span>
        </div>
        {trucks.length === 0 ? (
          <EmptyState title="Niciun camion propriu activ" text="Adaugă vehicule în Flotă ca să le vezi aici." />
        ) : (
          <div className="overflow-x-auto" tabIndex={0} aria-label="Cronologie camioane">
            <div style={{ minWidth: LABEL_PX + days * DAY_PX }}>
              <div className="grid border-b border-line" style={{ gridTemplateColumns: `${LABEL_PX}px 1fr` }}>
                <div className="sticky left-0 z-10 border-r border-line bg-[var(--a-panel)] px-3 py-2 text-[0.75rem] font-medium text-ink-3">Camion</div>
                <div className="flex">
                  {dates.map((d) => (
                    <div key={d} className={`flex-1 border-l border-line py-1.5 text-center text-[0.75rem] leading-tight ${d === todayIso ? "font-semibold text-[var(--tone-blue-fg)]" : dow(d) >= 5 ? "text-ink-3" : "text-ink-2"}`}>
                      {DAYS[dow(d)]}
                      <br />
                      <span className="tabular">{d.slice(8)}.{d.slice(5, 7)}</span>
                    </div>
                  ))}
                </div>
              </div>
              {rows.map(({ v, visible, lanes, frees }) => (
                <div key={v.id} className="grid border-b border-line last:border-b-0" style={{ gridTemplateColumns: `${LABEL_PX}px 1fr` }}>
                  <div className="sticky left-0 z-10 flex flex-col justify-center border-r border-line bg-[var(--a-panel)] px-3 py-2">
                    <Link href={`/admin/flota/${v.id}`} className="row-link tabular text-[0.8125rem] font-medium">
                      {v.data.plate}
                    </Link>
                    <span className="truncate text-[0.75rem] text-ink-3">{v.data.make}</span>
                  </div>
                  <div className="relative" style={{ height: lanes * LANE_PX + 8, ...gridBg }}>
                    {frees.map(({ free, items }) => (
                      <FreeSeg key={free.start} free={free} count={items.length} left={pct(free.start)} width={pct(free.end) - pct(free.start)} />
                    ))}
                    {visible.map((b) => {
                      const tone = statusOf("order", b.order.status).tone;
                      const left = pct(b.start);
                      const width = Math.max(1.5, pct(b.end) - left);
                      const label = `${b.order.number ?? "Comandă"} · ${b.from} → ${b.to}`;
                      return (
                        <Link
                          key={b.order.id}
                          href={`/admin/comenzi/${b.order.id}`}
                          title={`${label}\n${fmtDt(b.start)} → ${fmtDt(b.end)} · ${statusOf("order", b.order.status).label}`}
                          className="absolute z-[1] block truncate rounded-md px-1.5 text-[0.75rem] leading-[26px] hover:opacity-80"
                          style={{ left: `${left}%`, width: `${Math.min(width, 100 - left)}%`, top: 4 + b.lane * LANE_PX, height: 26, background: `var(--tone-${tone}-bg)`, color: `var(--tone-${tone}-fg)`, border: `1px solid color-mix(in srgb, var(--tone-${tone}-fg) 35%, transparent)` }}
                        >
                          {label}
                        </Link>
                      );
                    })}
                    {todayLeft != null ? <span aria-hidden className="pointer-events-none absolute inset-y-0 z-[2] w-px bg-[var(--tone-red-fg)]" style={{ left: `${todayLeft}%` }} /> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Panel>

      <Panel flush title="Retururi posibile" subtitle="Cotații și comenzi fără camion care se încarcă în intervalul liber, cele mai apropiate de locul descărcării primele.">
        {retur.length === 0 ? (
          <div className="p-5 text-[0.875rem] text-ink-3">Nicio sugestie de retur în perioada afișată.</div>
        ) : (
          <ul className="divide-y divide-[var(--color-line)]">
            {retur.map(({ v, free, items }) => (
              <li key={`${v.id}-${free.start}`} className="px-4 py-3 sm:px-5">
                <p className="text-[0.875rem] text-ink">
                  <Link href={`/admin/flota/${v.id}`} className="row-link tabular font-medium">
                    {v.data.plate}
                  </Link>{" "}
                  <span className="text-ink-3">
                    liber din {fmtDt(free.start)} în {placeOf(free.at)} {free.open ? "până la sfârșitul perioadei" : `până la ${fmtDt(free.end)}`} ({fmtSpan(free.end - free.start)})
                  </span>
                </p>
                <ul className="mt-2 space-y-1.5">
                  {items.map((s) => (
                    <SuggestionRow key={s.id} s={s} />
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function FreeSeg({ free, count, left, width }: { free: Free; count: number; left: number; width: number }) {
  return (
    <div
      className="pointer-events-none absolute inset-y-1 flex items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-md border border-dashed border-line-strong px-1 text-[0.6875rem] text-ink-3"
      style={{ left: `${left}%`, width: `${width}%` }}
      title={`Liber ${fmtDt(free.start)} → ${fmtDt(free.end)}`}
    >
      Liber · {fmtSpan(free.end - free.start)}
      {count ? <span className="rounded px-1 font-medium" style={{ background: "var(--tone-violet-bg)", color: "var(--tone-violet-fg)" }}>Retur {count}</span> : null}
    </div>
  );
}

function SuggestionRow({ s }: { s: Suggestion }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.8125rem]">
      <CornerDownRight size={13} aria-hidden className="text-ink-3" />
      <Badge tone={s.kind === "quote" ? "violet" : "amber"}>{s.kind === "quote" ? "Cotație" : "Comandă"}</Badge>
      <Link href={s.href} className="row-link font-medium">
        {s.number ?? "—"}
      </Link>
      <span className="text-ink-2">
        {s.from} → {s.to}
      </span>
      <span className="text-ink-3">· încărcare {fmtDt(s.loadMs)}</span>
      <span className="text-ink-3">· {s.match === "gps" ? `~${s.km} km până la încărcare` : s.match === "city" ? "același oraș" : "aceeași țară"}</span>
    </li>
  );
}
