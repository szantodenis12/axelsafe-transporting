"use client";

import { useMemo, useState } from "react";
import { TmsMap, type MapLine, type MapMarker } from "@/components/admin/map/TmsMap";
import type { LiveOrder } from "./live";

/** Active orders on a map: stops, line per order (coloured by status) and the (estimated) truck position. */
export function LiveMap({ orders }: { orders: LiveOrder[] }) {
  const statuses = useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const o of orders) m.set(o.status, { label: o.statusLabel, n: (m.get(o.status)?.n ?? 0) + 1 });
    return [...m.entries()];
  }, [orders]);
  const [off, setOff] = useState<string[]>([]);
  const shown = useMemo(() => orders.filter((o) => !off.includes(o.status)), [orders, off]);
  const markers = useMemo<MapMarker[]>(() => shown.flatMap((o) => o.markers), [shown]);
  const lines = useMemo<MapLine[]>(() => shown.filter((o) => o.line.length >= 2).map((o) => ({ id: o.id, points: o.line, tone: o.tone, dashed: !o.hasRoute })), [shown]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrează după status">
        {statuses.map(([k, v]) => {
          const on = !off.includes(k);
          return (
            <button key={k} type="button" className="a-chip" aria-pressed={on} style={on ? undefined : { opacity: 0.55 }} onClick={() => setOff((s) => (on ? [...s, k] : s.filter((x) => x !== k)))}>
              <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: `var(--tone-${orders.find((o) => o.status === k)?.tone ?? "grey"}-solid)` }} />
              {v.label} <span className="tabular font-mono text-[0.75rem] text-ink-3">{v.n}</span>
            </button>
          );
        })}
      </div>
      <TmsMap markers={markers} polylines={lines} height={420} fitKey={off.join(",")} ariaLabel="Hartă cu cursele în desfășurare" />
      <p className="mt-3 text-[0.8125rem] text-ink-3">Pozițiile camioanelor sunt estimate după program și status (fără GPS). Linia punctată = linie dreaptă între opriri; linia plină = rută salvată.</p>
    </div>
  );
}
