"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Calculator, Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { Field, Notice } from "@/components/admin/kit";
import { ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { TmsMap, type MapLine, type MapMarker } from "@/components/admin/map/TmsMap";
import { fmtNum } from "@/lib/tms/format";
import type { LatLon } from "@/lib/tms/geo";
import type { RouteData } from "@/lib/tms/kinds";
import { parseNumber } from "@/lib/tms/forms";
import { fmtDuration, PROVIDER_LABEL } from "@/lib/tms/route-format";
import { previewRoute, saveRoute } from "./actions";

export type LocationPick = { id: string; label: string; lat: number; lon: number };
type Pt = { key: string; lat: number; lon: number; label: string; locationId?: string };
type Result = { geometry: LatLon[]; distanceKm?: number; durationMin?: number; provider?: string; approximate?: boolean; relaxed?: boolean };

let seq = 0;
const newKey = () => `p${Date.now().toString(36)}${seq++}`;

export function RouteEditor({ id, initial, locations, truckProvider }: { id?: string; initial?: RouteData; locations: LocationPick[]; truckProvider: boolean }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [points, setPoints] = useState<Pt[]>(() => (initial?.points ?? []).map((p) => ({ key: newKey(), lat: p.lat, lon: p.lon, label: p.label ?? "", locationId: p.locationId })));
  const [weight, setWeight] = useState(initial?.profile.weightT != null ? String(initial.profile.weightT) : "");
  const [height, setHeight] = useState(initial?.profile.heightM != null ? String(initial.profile.heightM) : "");
  const [hazmat, setHazmat] = useState(!!initial?.profile.hazmat);
  const [result, setResult] = useState<Result | null>(initial?.geometry ? { geometry: initial.geometry, distanceKm: initial.distanceKm, durationMin: initial.durationMin, provider: initial.provider, approximate: initial.approximate } : null);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [fitN, setFitN] = useState(0);
  const [pick, setPick] = useState("");

  const touch = () => setStale(true);
  const addPoint = useCallback((lat: number, lon: number, label = "", locationId?: string) => {
    setPoints((ps) => [...ps, { key: newKey(), lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, label, locationId }]);
    setStale(true);
  }, []);
  const move = useCallback((key: string, lat: number, lon: number) => {
    setPoints((ps) => ps.map((p) => (p.key === key ? { ...p, lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, locationId: undefined } : p)));
    setStale(true);
  }, []);

  const markers = useMemo<MapMarker[]>(
    () =>
      points.map((p, i) => ({
        id: p.key,
        lat: p.lat,
        lon: p.lon,
        kind: "waypoint",
        text: i === 0 ? "A" : i === points.length - 1 ? "B" : String(i),
        tone: i === 0 ? "green" : i === points.length - 1 ? "red" : "violet",
        label: p.label || (i === 0 ? "Origine" : i === points.length - 1 ? "Destinație" : `Punct ${i}`),
        details: [`${p.lat}, ${p.lon}`],
      })),
    [points],
  );
  const lines = useMemo<MapLine[]>(() => {
    if (result?.geometry.length) return [{ id: "route", points: result.geometry, tone: stale ? "grey" : "blue", dashed: stale }];
    if (points.length >= 2) return [{ id: "straight", points: points.map((p) => [p.lat, p.lon] as [number, number]), tone: "grey", dashed: true }];
    return [];
  }, [result, points, stale]);

  const compute = () => {
    setError(null);
    start(async () => {
      const r = await previewRoute({ points: points.map((p) => ({ lat: p.lat, lon: p.lon })), weightT: parseNumber(weight), heightM: parseNumber(height), hazmat });
      if (!r.ok) return setError(r.error);
      setResult({ geometry: r.geometry, distanceKm: r.distanceKm, durationMin: r.durationMin, provider: r.provider, approximate: r.approximate, relaxed: r.relaxed });
      setStale(false);
      setFitN((n) => n + 1);
    });
  };

  const swap = (i: number, j: number) => {
    setPoints((ps) => {
      if (j < 0 || j >= ps.length) return ps;
      const c = [...ps];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });
    touch();
  };

  const payload = JSON.stringify({
    name,
    notes,
    points: points.map((p) => ({ lat: p.lat, lon: p.lon, label: p.label || undefined, locationId: p.locationId })),
    weightT: parseNumber(weight),
    heightM: parseNumber(height),
    hazmat,
    geometry: result?.geometry,
    distanceKm: result?.distanceKm,
    durationMin: result?.durationMin,
    provider: result?.provider,
    approximate: result?.approximate,
  });

  return (
    <ActionForm action={saveRoute} className="space-y-6">
      {id ? <input type="hidden" name="id" value={id} /> : null}
      <input type="hidden" name="payload" value={payload} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="a-panel">
          <div className="a-panel-head">
            <div>
              <h2 className="a-h2">Hartă</h2>
              <p className="mt-0.5 text-[0.8125rem] text-ink-3">Click pe hartă adaugă un punct. Trage punctele ca să le muți.</p>
            </div>
          </div>
          <div className="a-panel-body">
            <TmsMap markers={markers} polylines={lines} fitBounds fitKey={`${id ?? "new"}:${fitN}`} height={440} onMapClick={(lat, lon) => addPoint(lat, lon)} draggableWaypoints onWaypointMove={move} ariaLabel="Editor de rută" />
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.875rem]" aria-live="polite">
              <span>
                Distanță: <strong className="tabular">{result?.distanceKm != null ? `${fmtNum(result.distanceKm, 1)} km` : "—"}</strong>
              </span>
              <span>
                Durată: <strong className="tabular">{fmtDuration(result?.durationMin)}</strong>
              </span>
              {result?.provider ? <span className="text-ink-3">{PROVIDER_LABEL[result.provider] ?? result.provider}</span> : null}
              {stale ? <span style={{ color: "var(--tone-amber-fg)" }}>Ai modificat ruta — recalculează.</span> : null}
            </div>
            {result?.approximate ? (
              <div className="mt-3">
                <Notice tone="amber">Calcul aproximativ (profil autoturism){truckProvider ? "" : " — adaugă cheia OpenRouteService pentru profil de camion."}</Notice>
              </div>
            ) : null}
            {result?.relaxed ? (
              <div className="mt-3">
                <Notice tone="amber">Nu există un drum care să respecte toate restricțiile (greutate / înălțime / ADR), așa că ruta e calculată fără ele. Verifică traseul pe hartă înainte să-l trimiți șoferului.</Notice>
              </div>
            ) : null}
            {error ? (
              <div role="alert" className="mt-3">
                <Notice tone="red">{error}</Notice>
              </div>
            ) : null}
          </div>
        </section>

        <div className="space-y-6">
          <section className="a-panel">
            <div className="a-panel-head">
              <h2 className="a-h2">Detalii rută</h2>
            </div>
            <div className="a-panel-body grid gap-4">
              <Field label="Denumire" name="name" required>
                <input id="name" className="a-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Cluj → Hamburg" maxLength={120} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Greutate (t)" name="weightT">
                  <input id="weightT" className="a-input" inputMode="decimal" value={weight} onChange={(e) => { setWeight(e.target.value); touch(); }} placeholder="40" />
                </Field>
                <Field label="Înălțime (m)" name="heightM">
                  <input id="heightM" className="a-input" inputMode="decimal" value={height} onChange={(e) => { setHeight(e.target.value); touch(); }} placeholder="4" />
                </Field>
              </div>
              <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
                <input type="checkbox" className="a-check" checked={hazmat} onChange={(e) => { setHazmat(e.target.checked); touch(); }} /> Marfă ADR (periculoasă)
              </label>
              <Field label="Note" name="notes">
                <textarea id="notes" className="a-textarea" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </section>

          <section className="a-panel">
            <div className="a-panel-head">
              <h2 className="a-h2">Puncte ({points.length})</h2>
            </div>
            <div className="a-panel-body space-y-3">
              <div className="flex gap-2">
                <label htmlFor="loc-pick" className="sr-only">
                  Adaugă din locații salvate
                </label>
                <select id="loc-pick" className="a-select min-w-0 flex-1" value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">Adaugă din locații salvate…</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="a-btn"
                  disabled={!pick}
                  onClick={() => {
                    const l = locations.find((x) => x.id === pick);
                    if (!l) return;
                    addPoint(l.lat, l.lon, l.label, l.id);
                    setPick("");
                    setFitN((n) => n + 1);
                  }}
                >
                  <Plus size={15} aria-hidden /> Adaugă
                </button>
              </div>
              {points.length ? (
                <ol className="space-y-2">
                  {points.map((p, i) => (
                    <li key={p.key} className="rounded-xl border border-line p-2.5">
                      <div className="flex items-center gap-2">
                        <span className="a-icon !h-7 !w-7 shrink-0 text-[0.75rem] font-semibold" data-tone={i === 0 ? "green" : i === points.length - 1 ? "red" : "violet"}>
                          {i === 0 ? "A" : i === points.length - 1 ? "B" : i}
                        </span>
                        <input aria-label={`Denumire punct ${i + 1}`} className="a-input a-input-sm min-w-0 flex-1" value={p.label} placeholder={i === 0 ? "Origine" : i === points.length - 1 ? "Destinație" : "Punct intermediar"} onChange={(e) => setPoints((ps) => ps.map((x) => (x.key === p.key ? { ...x, label: e.target.value } : x)))} />
                        <button type="button" className="a-btn a-btn-ghost a-btn-icon" aria-label={`Mută punctul ${i + 1} mai sus`} disabled={i === 0} onClick={() => swap(i, i - 1)}>
                          <ArrowUp size={15} aria-hidden />
                        </button>
                        <button type="button" className="a-btn a-btn-ghost a-btn-icon" aria-label={`Mută punctul ${i + 1} mai jos`} disabled={i === points.length - 1} onClick={() => swap(i, i + 1)}>
                          <ArrowDown size={15} aria-hidden />
                        </button>
                        <button type="button" className="a-btn a-btn-ghost a-btn-icon" aria-label={`Șterge punctul ${i + 1}`} onClick={() => { setPoints((ps) => ps.filter((x) => x.key !== p.key)); touch(); }}>
                          <Trash2 size={15} aria-hidden />
                        </button>
                      </div>
                      <p className="mt-1 pl-9 text-[0.75rem] tabular text-ink-3">
                        {p.lat}, {p.lon}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="flex items-center gap-2 text-[0.875rem] text-ink-3">
                  <MapPin size={15} aria-hidden /> Fă click pe hartă sau alege o locație salvată.
                </p>
              )}
              {points.length > 11 ? (
                <p className="flex items-start gap-2 text-[0.8125rem]" style={{ color: "var(--tone-amber-fg)" }}>
                  <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" /> Google Maps acceptă maximum 9 puncte intermediare în link.
                </p>
              ) : null}
            </div>
          </section>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="a-btn" disabled={busy || points.length < 2} onClick={compute}>
              {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Calculator size={15} aria-hidden />} Calculează ruta
            </button>
            <SubmitButton>Salvează ruta</SubmitButton>
          </div>
        </div>
      </div>
    </ActionForm>
  );
}
