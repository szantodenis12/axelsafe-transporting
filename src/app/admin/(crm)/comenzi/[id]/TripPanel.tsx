import { Gauge } from "lucide-react";
import { Badge, DescList, Notice, Panel } from "@/components/admin/kit";
import { TripProgressBar } from "@/components/admin/TripProgressBar";
import { ORDER_STATUS, type OrderData } from "@/lib/tms/kinds";
import { fmtAgo, fmtInt } from "@/lib/tms/format";
import { fmtEta, TRIP_STATUS_LABEL, TRIP_STATUS_TONE, type TripProgress } from "@/lib/tms/progress";

const sourceLabel = (lp: OrderData["lastPosition"]) => (!lp ? "estimare" : lp.source === "provider" ? "furnizor GPS" : "GPS șofer");
const fmtMargin = (ms: number) => {
  const m = Math.round(Math.abs(ms) / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
};

/** "Cursă" panel of the order page: % done, km, ETA, status against the unloading window, last position. */
export function TripPanel({ progress, lastPosition, suggestion, demo }: { progress: TripProgress | null; lastPosition: OrderData["lastPosition"]; suggestion?: string | null; demo?: boolean }) {
  return (
    <Panel title="Cursă" subtitle="Progres și sosire estimată din poziția GPS." className="mb-6">
      {!progress ? (
        <p className="text-[0.875rem] text-ink-3">Nu există încă o poziție GPS pentru această comandă (șoferul o trimite din linkul QR).</p>
      ) : (
        <div className="grid gap-5">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="flex items-center gap-2 text-[1.5rem] font-semibold tabular text-ink">
                <Gauge size={20} aria-hidden className="text-ink-3" /> {progress.pct}%
                {progress.estimate ? <span className="text-[0.75rem] font-normal text-ink-3">estimativ</span> : null}
              </span>
              {progress.status ? <Badge tone={TRIP_STATUS_TONE[progress.status]}>{TRIP_STATUS_LABEL[progress.status]}</Badge> : null}
            </div>
            <TripProgressBar pct={progress.pct} tone={progress.status ? TRIP_STATUS_TONE[progress.status] : "blue"} />
          </div>
          <DescList
            items={[
              { label: "Parcurși", value: `${fmtInt(progress.doneKm)} km` },
              { label: "Rămași", value: `${fmtInt(progress.remainingKm)} km` },
              { label: "Sosire estimată", value: fmtEta(progress.etaMs) },
              { label: "Descărcare planificată", value: progress.plannedMs != null ? fmtEta(progress.plannedMs) : "—" },
              {
                label: "Față de program",
                value: progress.marginMs == null || !progress.status ? "—" : progress.status === "late" ? `Întârziere ~${fmtMargin(progress.marginMs)}` : `${TRIP_STATUS_LABEL[progress.status]} · marjă ${fmtMargin(progress.marginMs)}`,
              },
              { label: "Ultima poziție", value: `${fmtAgo(new Date(progress.positionAt).toISOString())} · ${sourceLabel(lastPosition)}${progress.positionFresh ? "" : " (veche)"}` },
            ]}
          />
          <p className="text-[0.75rem] text-ink-3">
            {progress.estimate ? "Fără rută salvată: distanțele sunt linie dreaptă între opriri × 1,25 (alege o rută în comandă pentru valori reale)." : `Calculat pe ruta salvată${progress.offKm > 1 ? ` · la ${fmtInt(progress.offKm)} km de traseu` : ""}.`} ETA: {progress.etaSource === "formulă" ? "viteză medie + pauze și odihnă conform regulilor UE (45 min la 4,5 h, 11 h după 9 h de condus)" : `calculat de serviciul de rute (${progress.etaSource}) + pauze UE`}.
          </p>
        </div>
      )}
      {suggestion ? (
        <div className="mt-4">
          <Notice tone="violet" title={`Status sugerat de GPS: ${ORDER_STATUS[suggestion as keyof typeof ORDER_STATUS] ?? suggestion}`}>
            {demo ? "În modul demo nu se scrie nimic; în producție statusul s-ar schimba automat." : "Schimbarea automată este oprită (Setări › Stare sistem). Poți seta statusul manual."}
          </Notice>
        </div>
      ) : null}
    </Panel>
  );
}
