import Link from "next/link";
import { Pencil, Trash2, Wrench } from "lucide-react";
import { Badge, DataTable, EmptyState, Field, Notice, Panel, SelectOptions, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import type { PlanLevel, PlanStatus } from "@/lib/tms/fleet";
import { fmtDate, fmtInt } from "@/lib/tms/format";
import { CURRENCIES, DEFAULT_WARN_KM, MAINTENANCE_TYPES } from "@/lib/tms/kinds";
import type { Tone } from "@/lib/tms/status";
import { deleteMaintenancePlan, markMaintenanceDone, saveMaintenancePlan } from "./actions";

const LEVEL: Record<PlanLevel, { tone: Tone; label: string }> = {
  ok: { tone: "green", label: "OK" },
  soon: { tone: "amber", label: "În curând" },
  overdue: { tone: "red", label: "Depășit" },
  unknown: { tone: "grey", label: "—" },
};

const intervalText = (p: PlanStatus["plan"]) => [p.everyKm ? `${fmtInt(p.everyKm)} km` : "", p.everyMonths ? `${p.everyMonths} ${p.everyMonths === 1 ? "lună" : "luni"}` : ""].filter(Boolean).join(" / ");

/** "Mentenanță" tab: plans by km and / or months with next due, remaining and status. */
export function MentenantaTab({ id, currentKm, estimated, plans, editId, doneId, tabHref }: { id: string; currentKm: number | null; estimated: boolean; plans: PlanStatus[]; editId?: string; doneId?: string; tabHref: string }) {
  const editing = editId ? plans.find((p) => p.plan.id === editId)?.plan : undefined;
  const doing = doneId ? plans.find((p) => p.plan.id === doneId)?.plan : undefined;
  const order: Record<PlanLevel, number> = { overdue: 0, soon: 1, ok: 2, unknown: 3 };
  const sorted = [...plans].sort((a, b) => order[a.level] - order[b.level] || a.plan.type.localeCompare(b.plan.type, "ro"));
  const columns: Column<PlanStatus>[] = [
    {
      key: "type",
      label: "Tip",
      render: (s) => (
        <div>
          <span className="font-medium">{s.plan.type}</span>
          {s.plan.notes ? <span className="block text-[0.8125rem] text-ink-3">{s.plan.notes}</span> : null}
        </div>
      ),
    },
    { key: "every", label: "La fiecare", hideBelow: "md", render: (s) => <span className="muted">{intervalText(s.plan) || "—"}</span> },
    {
      key: "last",
      label: "Ultima dată",
      hideBelow: "lg",
      render: (s) => <span className="muted">{[s.plan.lastKm != null ? `${fmtInt(s.plan.lastKm)} km` : "", s.plan.lastDate ? fmtDate(s.plan.lastDate) : ""].filter(Boolean).join(" · ") || "—"}</span>,
    },
    {
      key: "next",
      label: "Următoarea",
      render: (s) => (
        <span className="tabular">
          {s.nextKm != null ? <span className="block whitespace-nowrap">{fmtInt(s.nextKm)} km</span> : null}
          {s.nextDate ? <span className="block whitespace-nowrap">{fmtDate(s.nextDate)}</span> : null}
          {s.nextKm == null && !s.nextDate ? "—" : null}
        </span>
      ),
    },
    {
      key: "left",
      label: "Rămas",
      render: (s) => (
        <span className="tabular text-[0.875rem]">
          {s.remainingKm != null ? <span className="block whitespace-nowrap">{s.remainingKm < 0 ? `depășit cu ${fmtInt(-s.remainingKm)} km` : `${fmtInt(s.remainingKm)} km`}</span> : null}
          {s.remainingDays != null ? <span className="block whitespace-nowrap">{s.remainingDays < 0 ? `depășit cu ${-s.remainingDays} zile` : `${s.remainingDays} zile`}</span> : null}
          {s.remainingKm == null && s.remainingDays == null ? <span className="muted">{s.nextKm != null ? "fără kilometraj curent" : "—"}</span> : null}
        </span>
      ),
    },
    { key: "status", label: "Status", render: (s) => <Badge tone={LEVEL[s.level].tone}>{LEVEL[s.level].label}</Badge> },
    {
      key: "act",
      label: "",
      render: (s) => (
        <span className="flex items-center justify-end gap-1.5">
          <Link href={`${tabHref}&done=${s.plan.id}`} className="a-btn a-btn-sm">
            Efectuat
          </Link>
          <Link href={`${tabHref}&plan=${s.plan.id}`} className="a-btn a-btn-sm a-btn-ghost a-btn-icon" aria-label="Modifică planul">
            <Pencil size={14} />
          </Link>
          <ActionButton action={deleteMaintenancePlan} fields={{ id, planId: s.plan.id }} confirm="Ștergi planul?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon">
            <Trash2 size={14} aria-label="Șterge planul" />
          </ActionButton>
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-6">
      {currentKm == null && plans.some((p) => p.plan.everyKm) ? (
        <Notice tone="amber" title="Nu avem kilometrajul curent">
          Adaugă o citire în tabul Kilometraj, ca să calculăm cât a mai rămas până la scadențele în km.
        </Notice>
      ) : null}
      <Panel flush title="Mentenanță" subtitle={currentKm != null ? `Kilometraj curent: ${estimated ? "≈ " : ""}${fmtInt(currentKm)} km. Avertizăm cu ${fmtInt(DEFAULT_WARN_KM)} km (sau 20 de zile) înainte.` : undefined}>
        <DataTable columns={columns} rows={sorted} rowKey={(s) => s.plan.id} empty={<EmptyState icon={Wrench} title="Niciun plan de mentenanță" text="Adaugă mai jos schimbul de ulei, revizia, plăcuțele de frână …, cu interval în km și / sau luni." />} />
      </Panel>

      {doing ? (
        <ActionForm key={`done-${doing.id}`} action={markMaintenanceDone} className="contents">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="planId" value={doing.id} />
          <Panel title={`Marchează efectuat: ${doing.type}`} subtitle={`Salvăm kilometrajul curent${currentKm != null ? ` (${estimated ? "≈ " : ""}${fmtInt(currentKm)} km)` : ""} și data de azi ca ultimă efectuare.`}>
            <div className="grid grid-cols-12 gap-x-4 gap-y-4">
              <Field label="Cost (opțional)" name="amount" className="col-span-8 sm:col-span-4" hint="Dacă completezi suma, adăugăm o cheltuială „Reparații auto” pe acest vehicul.">
                <input id="amount" name="amount" inputMode="decimal" className="a-input" />
                <FieldError name="amount" />
              </Field>
              <Field label="Monedă" name="currency" className="col-span-4 sm:col-span-2">
                <select id="currency" name="currency" defaultValue="RON" className="a-select">
                  <SelectOptions options={[...CURRENCIES]} />
                </select>
              </Field>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <Link href={tabHref} className="a-btn">
                Renunță
              </Link>
              <SubmitButton>Marchează efectuat</SubmitButton>
            </div>
          </Panel>
        </ActionForm>
      ) : null}

      <ActionForm key={editing?.id ?? "new"} action={saveMaintenancePlan} resetOnSuccess className="contents">
        <input type="hidden" name="id" value={id} />
        {editing ? <input type="hidden" name="planId" value={editing.id} /> : null}
        <Panel title={editing ? "Modifică planul" : "Adaugă plan de mentenanță"} subtitle="Completează intervalul în km, în luni sau ambele, plus când s-a făcut ultima dată.">
          <div className="grid grid-cols-12 gap-x-4 gap-y-4">
            <Field label="Tip" name="type" required className="col-span-12 sm:col-span-6 md:col-span-4">
              <input id="type" name="type" list={`maint-types-${id}`} defaultValue={editing?.type} className="a-input" required />
              <datalist id={`maint-types-${id}`}>
                {MAINTENANCE_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <FieldError name="type" />
            </Field>
            <Field label="La fiecare … km" name="everyKm" className="col-span-6 md:col-span-2">
              <input id="everyKm" name="everyKm" inputMode="numeric" defaultValue={editing?.everyKm} className="a-input" placeholder="ex. 45.000" />
              <FieldError name="everyKm" />
            </Field>
            <Field label="La fiecare … luni" name="everyMonths" className="col-span-6 md:col-span-2">
              <input id="everyMonths" name="everyMonths" inputMode="numeric" defaultValue={editing?.everyMonths} className="a-input" placeholder="ex. 12" />
            </Field>
            <Field label="Avertizare cu … km" name="warnKm" className="col-span-12 sm:col-span-6 md:col-span-4">
              <input id="warnKm" name="warnKm" inputMode="numeric" defaultValue={editing?.warnKm} className="a-input" placeholder={String(DEFAULT_WARN_KM)} />
            </Field>
            <Field label="Km la ultima efectuare" name="lastKm" className="col-span-6 md:col-span-4">
              <input id="lastKm" name="lastKm" inputMode="numeric" defaultValue={editing?.lastKm} className="a-input" />
              <FieldError name="lastKm" />
            </Field>
            <Field label="Data ultimei efectuări" name="lastDate" className="col-span-6 md:col-span-4">
              <input id="lastDate" name="lastDate" type="date" defaultValue={editing?.lastDate} className="a-input" />
              <FieldError name="lastDate" />
            </Field>
            <Field label="Observații" name="notes" className="col-span-12 md:col-span-4">
              <input id="notes" name="notes" defaultValue={editing?.notes} className="a-input" />
            </Field>
          </div>
          <div className="mt-4 flex items-center justify-end gap-2">
            {editing ? (
              <Link href={tabHref} className="a-btn">
                Renunță
              </Link>
            ) : null}
            <SubmitButton>{editing ? "Salvează planul" : "Adaugă planul"}</SubmitButton>
          </div>
        </Panel>
      </ActionForm>
    </div>
  );
}
