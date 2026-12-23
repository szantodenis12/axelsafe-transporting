"use client";

import { useRef, useState, useTransition } from "react";
import { Calculator, Loader2 } from "lucide-react";
import { Field } from "@/components/admin/kit";
import { fmtMoney, fmtNum } from "@/lib/tms/format";
import { parseNumber } from "@/lib/tms/forms";
import { parseGps } from "@/lib/tms/maps";
import { kmForStops } from "../../rute/actions";
import type { RouteOption } from "./shared";

type Rate = { label: string; price?: number; currency: string };

/** "Rută" select + "Kilometri traseu" + "Calculează km din opriri" (+ price hint for per-km rates). */
export function RouteKm({ routes, initialRouteId, initialKm, rates }: { routes: RouteOption[]; initialRouteId?: string; initialKm?: number; rates: Rate[] }) {
  const [routeId, setRouteId] = useState(initialRouteId ?? "");
  const [km, setKm] = useState(initialKm != null ? String(initialKm) : "");
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [busy, start] = useTransition();
  const anchor = useRef<HTMLDivElement>(null);

  const compute = () => {
    setMsg(null);
    const form = anchor.current?.closest("form");
    if (!form) return;
    const fd = new FormData(form);
    const pick = (kind: "load" | "unload") =>
      [...fd.entries()]
        .map(([k, v]) => ({ m: k.match(new RegExp(`^${kind}\\.(\\d+)\\.gps$`)), v }))
        .filter((x): x is { m: RegExpMatchArray; v: FormDataEntryValue } => !!x.m)
        .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
        .map((x) => (typeof x.v === "string" ? parseGps(x.v) : null))
        .filter((p): p is [number, number] => !!p);
    const pts = [...pick("load"), ...pick("unload")];
    if (pts.length < 2) return setMsg({ tone: "err", text: "Completează coordonatele GPS la încărcare și la descărcare." });
    start(async () => {
      const r = await kmForStops(pts.map(([lat, lon]) => ({ lat, lon })));
      if (!r.ok) return setMsg({ tone: "err", text: r.error });
      setKm(String(r.km));
      setRouteId("");
      setMsg({ tone: "ok", text: r.approximate ? "Calcul aproximativ (profil autoturism)." : "Calculat pentru camion." });
    });
  };

  const kmNum = parseNumber(km);
  const hints = kmNum ? rates.filter((r) => r.price) : [];

  return (
    <>
      <Field label="Rută" name="routeId" hint={routes.length ? "Opțional; completează kilometrii." : "Nu ai rute salvate."} className="col-span-12 sm:col-span-6 md:col-span-3">
        <select
          id="routeId"
          name="routeId"
          className="a-select"
          value={routeId}
          onChange={(e) => {
            setRouteId(e.target.value);
            const r = routes.find((x) => x.id === e.target.value);
            if (r?.distanceKm) setKm(String(Math.round(r.distanceKm)));
          }}
        >
          <option value="">Fără rută</option>
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
              {r.distanceKm ? ` · ${fmtNum(r.distanceKm, 0)} km` : ""}
            </option>
          ))}
          {routeId && !routes.some((r) => r.id === routeId) ? <option value={routeId}>Rută arhivată</option> : null}
        </select>
      </Field>
      <Field label="Kilometri traseu" name="route.km" hint="Opțional; apare în lista de comenzi." className="col-span-12 sm:col-span-6 md:col-span-3">
        <div ref={anchor}>
          <input id="route.km" name="route.km" value={km} onChange={(e) => setKm(e.target.value)} inputMode="numeric" className="a-input" placeholder="ex. 2.150" />
        </div>
        <button type="button" className="a-btn a-btn-sm mt-2" onClick={compute} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Calculator size={14} aria-hidden />} Calculează km din opriri
        </button>
        {msg ? (
          <p role="status" className="mt-1.5 text-[0.8125rem]" style={{ color: msg.tone === "ok" ? "var(--tone-green-fg)" : "var(--tone-red-fg)" }}>
            {msg.text}
          </p>
        ) : null}
        {hints.map((r) => (
          <p key={r.label} className="mt-1.5 text-[0.8125rem] text-ink-3">
            {r.label}: {fmtNum(kmNum, 0)} km × {fmtMoney(r.price, r.currency)} = <strong className="text-ink-2">{fmtMoney((kmNum ?? 0) * (r.price ?? 0), r.currency)}</strong>
          </p>
        ))}
      </Field>
    </>
  );
}
