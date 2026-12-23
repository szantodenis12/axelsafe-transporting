import Link from "next/link";
import { Gauge, Trash2 } from "lucide-react";
import { Badge, DataTable, DescList, EmptyState, Field, Panel, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import type { FuelStats, OdometerEstimate, OdometerTrip } from "@/lib/tms/fleet";
import { fmtDate, fmtInt, fmtNum } from "@/lib/tms/format";
import { today, type OdometerReading } from "@/lib/tms/kinds";
import { addOdometerReading, deleteOdometerReading } from "./actions";

const SOURCE: Record<OdometerReading["source"], string> = { manual: "Manuală", trip: "Din curse", gps: "GPS" };
const l100 = (n: number | null | undefined) => (n == null ? "—" : `${fmtNum(n, 1)} l/100 km`);

/** "Kilometraj" tab of the vehicle: current km (estimate), fuel consumption, trips counted, readings + add form. */
export function KilometrajTab({ id, est, positions, stats, readings }: { id: string; est: OdometerEstimate; positions: { km: number; orders: number } | null; stats: FuelStats; readings: OdometerReading[] }) {
  const tripCols: Column<OdometerTrip>[] = [
    {
      key: "order",
      label: "Comandă",
      render: (t) => (
        <Link href={`/admin/comenzi/${t.id}`} className="row-link">
          {t.number ?? "Comandă"}
        </Link>
      ),
    },
    { key: "date", label: "Data", render: (t) => <span className="tabular">{fmtDate(t.date)}</span> },
    { key: "route", label: "Traseu", hideBelow: "sm", render: (t) => <span className="muted">{t.route}</span> },
    { key: "km", label: "Km", num: true, render: (t) => <span className="tabular">{fmtInt(t.km)}</span> },
  ];
  const readingCols: Column<OdometerReading>[] = [
    { key: "date", label: "Data", render: (r) => <span className="tabular">{fmtDate(r.date)}</span> },
    { key: "km", label: "Km", num: true, render: (r) => <span className="tabular font-medium">{fmtInt(r.km)}</span> },
    { key: "source", label: "Sursă", render: (r) => <Badge tone={r.source === "gps" ? "teal" : r.source === "trip" ? "blue" : "grey"}>{SOURCE[r.source]}</Badge> },
    { key: "note", label: "Notă", hideBelow: "sm", render: (r) => <span className="muted">{r.note || "—"}</span> },
    {
      key: "del",
      label: "",
      render: (r) => (
        <span className="flex justify-end">
          <ActionButton action={deleteOdometerReading} fields={{ id, readingId: r.id }} confirm="Ștergi citirea?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon">
            <Trash2 size={14} aria-label="Șterge citirea" />
          </ActionButton>
        </span>
      ),
    },
  ];
  const estimated = est.trips.length > 0;
  const lastKm = readings[0]?.km;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Kilometraj curent">
          {est.km != null && est.base ? (
            <>
              <p className="tabular text-[1.75rem] font-semibold leading-tight text-ink">
                {estimated ? "≈ " : ""}
                {fmtInt(est.km)} km
              </p>
              <p className="mt-1 text-[0.875rem] text-ink-3">{estimated ? "(estimat din curse)" : "Ultima citire, fără curse după ea."}</p>
              <DescList
                className="mt-4"
                items={[
                  { label: "Ultima citire", value: `${fmtInt(est.base.km)} km · ${fmtDate(est.base.date)} · ${SOURCE[est.base.source].toLowerCase()}` },
                  { label: "Curse după citire", value: estimated ? `+ ${fmtInt(est.tripKm)} km din ${est.trips.length} ${est.trips.length === 1 ? "cursă" : "curse"}` : undefined },
                  { label: "km din pozițiile șoferului", value: positions ? `${fmtInt(positions.km)} km (din ${positions.orders} ${positions.orders === 1 ? "comandă" : "comenzi"})` : undefined },
                ]}
              />
            </>
          ) : (
            <p className="text-[0.9375rem] text-ink-2">Nu există nicio citire. Adaugă prima citire a kilometrajului mai jos, ca să putem estima kilometrajul curent din curse.</p>
          )}
          <p className="mt-4 text-[0.8125rem] text-ink-3">Citirile automate din GPS se activează când conectăm furnizorul de GPS (Arobs, FleetBox …).</p>
        </Panel>

        <Panel title="Consum de combustibil" subtitle="Din alimentările cu litri și kilometraj (Cheltuieli → Combustibil).">
          {stats.fills >= 2 && stats.last ? (
            <DescList
              items={[
                { label: "Ultimul consum", value: `${l100(stats.last.l100)} · ${fmtDate(stats.last.date)}` },
                { label: "Medie pe 90 de zile", value: l100(stats.avg90) },
                { label: "Alimentări cu km", value: stats.fills },
              ]}
            />
          ) : (
            <p className="text-[0.9375rem] text-ink-2">
              Completează litrii și kilometrajul la cel puțin două alimentări ale acestui vehicul.{" "}
              <Link href={`/admin/cheltuieli/noua?vehicleId=${id}`} className="row-link">
                Adaugă o alimentare
              </Link>
            </p>
          )}
        </Panel>
      </div>

      <Panel flush title="Curse luate în calcul" subtitle="Comenzi descărcate sau finalizate cu acest vehicul, după ultima citire.">
        <DataTable columns={tripCols} rows={est.trips} rowKey={(t) => t.id} empty={<EmptyState icon={Gauge} title="Nicio cursă după ultima citire" text="Kilometrii rutei din comenzi se adaugă automat la citirea de bază." />} />
      </Panel>

      <Panel flush title="Citiri">
        <DataTable columns={readingCols} rows={readings} rowKey={(r) => r.id} empty={<EmptyState icon={Gauge} title="Nicio citire a kilometrajului" />} />
      </Panel>

      <ActionForm action={addOdometerReading} resetOnSuccess className="contents">
        <input type="hidden" name="id" value={id} />
        <Panel title="Adaugă citire" subtitle={lastKm != null ? `Kilometrajul trebuie să fie cel puțin cel al citirii anterioare (${fmtInt(lastKm)} km).` : undefined}>
          <div className="grid grid-cols-12 gap-x-4 gap-y-4">
            <Field label="Data" name="date" required className="col-span-12 sm:col-span-4">
              <input id="date" name="date" type="date" defaultValue={today()} className="a-input" required />
              <FieldError name="date" />
            </Field>
            <Field label="Kilometraj" name="km" required className="col-span-12 sm:col-span-4">
              <input id="km" name="km" inputMode="numeric" className="a-input" placeholder="ex. 418.050" required />
              <FieldError name="km" />
            </Field>
            <Field label="Notă" name="note" className="col-span-12 sm:col-span-4">
              <input id="note" name="note" className="a-input" />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <SubmitButton>Adaugă citirea</SubmitButton>
          </div>
        </Panel>
      </ActionForm>
    </div>
  );
}
