"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Badge, Field, FormSection, SelectOptions } from "@/components/admin/kit";
import { ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { parseNumber } from "@/lib/tms/forms";
import { fmtMoney } from "@/lib/tms/format";
import {
  CURRENCIES,
  FLEET_TYPES,
  ORDER_STATUS,
  PAY_BY,
  PAYMENT_TERMS_MODE,
  RATE_MODES,
  TRANSPORT_TYPES,
  orderMargin,
  type Currency,
  type OrderData,
  type PartyTerms,
  type RateMode,
  type TransportType,
} from "@/lib/tms/kinds";
import { saveOrder } from "../actions";
import { CargoEditor, StopsEditor } from "./Editors";
import { RouteKm } from "./RouteKm";
import { numStr, type FormOptions, type PartnerOption } from "./shared";

type PartyState = {
  partnerId: string;
  contactName: string;
  rateMode: RateMode;
  price: string;
  currency: Currency;
  vatRate: string;
  paymentTermDays: string;
  paymentMode: string;
  payBy: string;
  priceInfo: string;
  extraInfo: string;
};

const toState = (t: PartyTerms): PartyState => ({
  partnerId: t.partnerId ?? "",
  contactName: t.contactName ?? "",
  rateMode: t.rateMode,
  price: numStr(t.price),
  currency: t.currency,
  vatRate: String(t.vatRate),
  paymentTermDays: String(t.paymentTermDays),
  paymentMode: t.paymentMode ?? "",
  payBy: t.payBy ?? "",
  priceInfo: t.priceInfo ?? "",
  extraInfo: t.extraInfo ?? "",
});

const toTerms = (s: PartyState): PartyTerms => ({
  partnerId: s.partnerId || undefined,
  rateMode: s.rateMode,
  price: parseNumber(s.price),
  currency: s.currency,
  vatRate: parseNumber(s.vatRate) ?? 0,
  paymentTermDays: parseNumber(s.paymentTermDays) ?? 0,
});

function PartyFields({ prefix, title, subtitle, partners, state, set, partnerLabel, carrierMode }: { prefix: "client" | "carrier"; title: string; subtitle?: string; partners: PartnerOption[]; state: PartyState; set: (p: Partial<PartyState>) => void; partnerLabel: string; carrierMode?: boolean }) {
  const n = (f: string) => `${prefix}.${f}`;
  const current = partners.find((p) => p.id === state.partnerId);
  const contacts = current?.contacts ?? [];
  return (
    <FormSection title={title} subtitle={subtitle}>
      <Field label="Tip tarif" name={n("rateMode")} className="col-span-12 md:col-span-3">
        <select id={n("rateMode")} name={n("rateMode")} value={state.rateMode} onChange={(e) => set({ rateMode: e.target.value as RateMode })} className="a-select">
          <SelectOptions options={RATE_MODES} />
        </select>
      </Field>
      <Field label={partnerLabel} name={n("partnerId")} required={!carrierMode} className="col-span-12 md:col-span-5">
        <select
          id={n("partnerId")}
          name={n("partnerId")}
          value={state.partnerId}
          onChange={(e) => {
            const p = partners.find((x) => x.id === e.target.value);
            set({
              partnerId: e.target.value,
              contactName: p?.contacts[0]?.name ?? "",
              ...(p
                ? {
                    currency: p.currency ?? state.currency,
                    vatRate: p.vatRate != null ? String(p.vatRate) : state.vatRate,
                    paymentTermDays: p.paymentTermDays != null ? String(p.paymentTermDays) : state.paymentTermDays,
                    paymentMode: p.paymentMode ?? state.paymentMode,
                  }
                : {}),
            });
          }}
          className="a-select"
        >
          <option value="">{carrierMode ? "Alege transportatorul…" : "Alege clientul…"}</option>
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.blocked ? " (blocat)" : ""}
            </option>
          ))}
        </select>
        <FieldError name={n("partnerId")} />
        {current?.blocked ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.8125rem]">
            <Badge tone="red">
              <AlertTriangle size={12} aria-hidden /> Blocat
            </Badge>
            <span className="text-ink-2">{current.blockedReason ?? "Partenerul este blocat."}</span>
          </p>
        ) : null}
      </Field>
      <Field label="Persoană de contact" name={n("contactName")} className="col-span-12 md:col-span-4">
        <select id={n("contactName")} name={n("contactName")} value={state.contactName} onChange={(e) => set({ contactName: e.target.value })} className="a-select">
          <option value="">{contacts.length ? "Alege contactul…" : "Fără contacte"}</option>
          {state.contactName && !contacts.some((c) => c.name === state.contactName) ? <option value={state.contactName}>{state.contactName}</option> : null}
          {contacts.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
              {c.phone ? ` · ${c.phone}` : ""}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Preț total (fără TVA)" name={n("price")} required={!carrierMode} className="col-span-6 md:col-span-3">
        <input id={n("price")} name={n("price")} value={state.price} onChange={(e) => set({ price: e.target.value })} className="a-input" inputMode="decimal" placeholder="0,00" />
        <FieldError name={n("price")} />
      </Field>
      <Field label="Monedă" name={n("currency")} required className="col-span-6 md:col-span-2">
        <select id={n("currency")} name={n("currency")} value={state.currency} onChange={(e) => set({ currency: e.target.value as Currency })} className="a-select">
          <SelectOptions options={CURRENCIES} />
        </select>
      </Field>
      <Field label="TVA %" name={n("vatRate")} required className="col-span-6 md:col-span-2">
        <input id={n("vatRate")} name={n("vatRate")} value={state.vatRate} onChange={(e) => set({ vatRate: e.target.value })} className="a-input" inputMode="decimal" />
      </Field>
      <Field label="Termen plată (zile)" name={n("paymentTermDays")} required className="col-span-6 md:col-span-2">
        <input id={n("paymentTermDays")} name={n("paymentTermDays")} value={state.paymentTermDays} onChange={(e) => set({ paymentTermDays: e.target.value })} className="a-input" inputMode="numeric" />
      </Field>
      <div className="col-span-12 md:col-span-3" />
      <Field label="Mod de plată" name={n("paymentMode")} className="col-span-12 md:col-span-6">
        <select id={n("paymentMode")} name={n("paymentMode")} value={state.paymentMode} onChange={(e) => set({ paymentMode: e.target.value })} className="a-select">
          <SelectOptions options={PAYMENT_TERMS_MODE} placeholder="—" />
        </select>
      </Field>
      <Field label="Plată prin" name={n("payBy")} className="col-span-12 md:col-span-6">
        <select id={n("payBy")} name={n("payBy")} value={state.payBy} onChange={(e) => set({ payBy: e.target.value })} className="a-select">
          <SelectOptions options={PAY_BY} placeholder="—" />
        </select>
      </Field>
      <Field label="Informații preț" name={n("priceInfo")} className="col-span-12 md:col-span-6">
        <textarea id={n("priceInfo")} name={n("priceInfo")} value={state.priceInfo} onChange={(e) => set({ priceInfo: e.target.value })} className="a-textarea" rows={2} />
      </Field>
      <Field label="Informații adiționale" name={n("extraInfo")} className="col-span-12 md:col-span-6">
        <textarea id={n("extraInfo")} name={n("extraInfo")} value={state.extraInfo} onChange={(e) => set({ extraInfo: e.target.value })} className="a-textarea" rows={2} />
      </Field>
    </FormSection>
  );
}

export type OrderFormProps = {
  id?: string;
  number?: string;
  status: string;
  initial: OrderData;
  options: FormOptions;
  forwarderId?: string;
  link: { quoteId?: string; leadId?: string; parentOrderId?: string };
  cancelHref: string;
};

export function OrderForm({ id, number, status, initial, options, forwarderId, link, cancelHref }: OrderFormProps) {
  const editing = !!id;
  const [series, setSeries] = useState(initial.series);
  const [type, setType] = useState<TransportType>(initial.transportType);
  const [client, setClient] = useState<PartyState>(() => toState(initial.client));
  const [carrier, setCarrier] = useState<PartyState>(() => toState(initial.carrier));
  const [plate, setPlate] = useState(initial.vehicle.plate ?? "");
  const [vehicleId, setVehicleId] = useState(initial.vehicle.vehicleId ?? "");
  const [truckType, setTruckType] = useState(initial.vehicle.truckType ?? "");
  const own = type === "road_own_fleet";

  const carriersSel = useMemo(() => options.carriers.filter((c) => !c.blocked || c.id === carrier.partnerId), [options.carriers, carrier.partnerId]);
  const vehicles = useMemo(() => {
    if (own) {
      const ownIds = new Set(options.carriers.filter((c) => c.own).map((c) => c.id));
      const v = options.vehicles.filter((x) => x.ownerId && ownIds.has(x.ownerId));
      return v.length ? v : options.vehicles;
    }
    return carrier.partnerId ? options.vehicles.filter((x) => x.ownerId === carrier.partnerId) : [];
  }, [own, carrier.partnerId, options.vehicles, options.carriers]);

  const margin = orderMargin({ client: toTerms(client), carrier: toTerms(carrier), extraCosts: initial.extraCosts, transportType: type });
  const seriesOpt = options.series.find((s) => s.name === series);

  return (
    <ActionForm action={saveOrder} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {link.quoteId ? <input type="hidden" name="quoteId" value={link.quoteId} /> : null}
      {link.leadId ? <input type="hidden" name="leadId" value={link.leadId} /> : null}
      {link.parentOrderId ? <input type="hidden" name="parentOrderId" value={link.parentOrderId} /> : null}
      {forwarderId ? <input type="hidden" name="forwarderId" value={forwarderId} /> : null}

      <FormSection title="Informații generale">
        <Field label="Dată" name="date" required className="col-span-12 sm:col-span-6 md:col-span-2">
          <input id="date" name="date" type="date" defaultValue={initial.date} className="a-input" />
          <FieldError name="date" />
        </Field>
        <Field label="Serie" name="series" required className="col-span-12 sm:col-span-6 md:col-span-3">
          {editing ? <input type="hidden" name="series" value={series} /> : null}
          <select
            id="series"
            name={editing ? undefined : "series"}
            value={series}
            disabled={editing}
            onChange={(e) => {
              setSeries(e.target.value);
              const t = options.series.find((s) => s.name === e.target.value)?.transportType;
              if (t && t in TRANSPORT_TYPES) setType(t as TransportType);
            }}
            className="a-select"
          >
            {options.series.map((s) => (
              <option key={s.name} value={s.name}>
                {s.label}
              </option>
            ))}
            {!options.series.some((s) => s.name === series) ? <option value={series}>{series}</option> : null}
          </select>
        </Field>
        <Field label="Număr" className="col-span-12 sm:col-span-6 md:col-span-2" hint={editing ? undefined : "Se rezervă la salvare."}>
          <div className="a-input flex items-center font-mono text-ink-2" aria-readonly>
            {editing ? number : seriesOpt?.number ?? "—"}
          </div>
        </Field>
        <Field label="Tip transport" name="transportType" required className="col-span-12 sm:col-span-6 md:col-span-5">
          <select id="transportType" name="transportType" value={type} onChange={(e) => setType(e.target.value as TransportType)} className="a-select">
            <SelectOptions options={TRANSPORT_TYPES} />
          </select>
        </Field>
        <Field label="Referință / Nr. comandă client" name="clientRef" className="col-span-12 md:col-span-4">
          <input id="clientRef" name="clientRef" defaultValue={initial.clientRef} className="a-input" />
        </Field>
        <Field label="Status comandă" name="status" className="col-span-12 sm:col-span-6 md:col-span-4">
          <select id="status" name="status" defaultValue={status} className="a-select">
            <SelectOptions options={ORDER_STATUS} />
          </select>
        </Field>
        <Field label="Forwarder" name="forwarderName" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="forwarderName" name="forwarderName" defaultValue={initial.forwarderName} className="a-input" />
        </Field>
        <Field label="Note comandă" name="notes" className="col-span-12">
          <textarea id="notes" name="notes" defaultValue={initial.notes} className="a-textarea" rows={2} />
        </Field>
      </FormSection>

      <PartyFields prefix="client" title="Informații client" partners={options.clients} state={client} set={(p) => setClient((s) => ({ ...s, ...p }))} partnerLabel="Client" />

      {own ? null : (
        <PartyFields prefix="carrier" title="Informații transportator" subtitle="Transportatorii blocați nu pot fi alesați." partners={carriersSel} state={carrier} set={(p) => setCarrier((s) => ({ ...s, ...p }))} partnerLabel="Transportator" carrierMode />
      )}

      <FormSection title="Informații vehicul">
        <RouteKm
          routes={options.routes ?? []}
          initialRouteId={initial.routeId}
          initialKm={initial.route?.km}
          rates={[
            ...(client.rateMode === "per_km" ? [{ label: "Preț client", price: parseNumber(client.price), currency: client.currency }] : []),
            ...(!own && carrier.rateMode === "per_km" ? [{ label: "Cost transportator", price: parseNumber(carrier.price), currency: carrier.currency }] : []),
          ]}
        />
        <Field label="Tip camion" name="vehicle.truckType" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="vehicle.truckType" name="vehicle.truckType" list="truck-types" value={truckType} onChange={(e) => setTruckType(e.target.value)} className="a-input" />
          <datalist id="truck-types">
            {FLEET_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Număr înmatriculare" name="vehicle.plate" className="col-span-12 sm:col-span-6 md:col-span-3" hint={vehicles.length ? "Alege din flotă sau scrie liber." : undefined}>
          <input
            id="vehicle.plate"
            name="vehicle.plate"
            list="plates"
            value={plate}
            onChange={(e) => {
              setPlate(e.target.value);
              const v = vehicles.find((x) => x.plate.toLowerCase() === e.target.value.trim().toLowerCase());
              setVehicleId(v?.id ?? "");
              if (v?.type && !truckType) setTruckType(v.type);
            }}
            className="a-input"
            autoComplete="off"
          />
          <datalist id="plates">
            {vehicles.map((v) => (
              <option key={v.id} value={v.plate}>
                {v.type}
              </option>
            ))}
          </datalist>
          <input type="hidden" name="vehicle.vehicleId" value={vehicleId} />
        </Field>
        <Field label="Număr remorcă" name="vehicle.trailerPlate" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="vehicle.trailerPlate" name="vehicle.trailerPlate" defaultValue={initial.vehicle.trailerPlate} className="a-input" />
        </Field>
        <div className="hidden md:col-span-3 md:block" />
        <Field label="Nume șofer" name="vehicle.driverName" className="col-span-12 sm:col-span-6 md:col-span-4">
          <input id="vehicle.driverName" name="vehicle.driverName" defaultValue={initial.vehicle.driverName} className="a-input" />
        </Field>
        <Field label="Telefon șofer" name="vehicle.driverPhone" className="col-span-12 sm:col-span-6 md:col-span-3">
          <input id="vehicle.driverPhone" name="vehicle.driverPhone" defaultValue={initial.vehicle.driverPhone} className="a-input" inputMode="tel" />
        </Field>
        <Field label="Note personale" name="vehicle.notes" className="col-span-12 md:col-span-5">
          <input id="vehicle.notes" name="vehicle.notes" defaultValue={initial.vehicle.notes} className="a-input" />
        </Field>
      </FormSection>

      <CargoEditor initial={initial.cargo} cargoTypes={options.cargoTypes} packaging={options.packaging} />
      <StopsEditor kind="load" initial={initial.stops} locations={options.locations} customs={options.customs} />
      <StopsEditor kind="unload" initial={initial.stops} locations={options.locations} customs={options.customs} />

      <section className="a-panel" aria-live="polite">
        <div className="a-panel-head">
          <h2 className="a-h2">Previzualizare marjă</h2>
        </div>
        <div className="grid grid-cols-2 gap-4 p-5 md:grid-cols-4">
          {margin ? (
            <>
              <Stat label="Venit" value={fmtMoney(margin.revenue, margin.currency)} />
              <Stat label="Cost" value={own ? "Flotă proprie" : fmtMoney(margin.cost, margin.currency)} />
              <Stat label="Marjă profit" value={fmtMoney(margin.margin, margin.currency)} strong tone={margin.margin < 0 ? "red" : "green"} />
              <Stat label="Profit (%)" value={`${String(margin.percent).replace(".", ",")} %`} strong tone={margin.margin < 0 ? "red" : "green"} />
            </>
          ) : (
            <p className="col-span-full text-[0.875rem] text-ink-3">Clientul și transportatorul au monede diferite, marja nu se calculează automat.</p>
          )}
        </div>
      </section>

      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="a-btn">
          Renunță
        </Link>
        <SubmitButton>{editing ? "Salvează modificările" : "Adaugă comanda"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

function Stat({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "red" | "green" }) {
  return (
    <div>
      <p className="a-label">{label}</p>
      <p className={`tabular mt-1 text-[1.125rem] ${strong ? "font-semibold" : ""}`} style={tone ? { color: `var(--tone-${tone}-fg)` } : undefined}>
        {value}
      </p>
    </div>
  );
}
