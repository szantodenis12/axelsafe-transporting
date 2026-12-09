import Link from "next/link";
import { Check, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Badge, DataTable, EmptyState, Field, Panel, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate } from "@/lib/tms/format";
import type { DatedAlert } from "@/lib/tms/kinds";
import type { ActionState } from "@/lib/tms/forms";
import { alertState, daysLabel } from "./shared";

type Act = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Alerte / expirări of a vehicle or employee: table + add/edit form (edit via ?alert=<id>). Shared by Flotă and Angajați. */
export function AlertsManager({
  id,
  alerts,
  suggestions,
  editId,
  tabHref,
  save,
  toggle,
  remove,
  showKm,
}: {
  id: string;
  alerts: DatedAlert[];
  suggestions: readonly string[];
  editId?: string;
  tabHref: string;
  save: Act;
  toggle: Act;
  remove: Act;
  showKm?: boolean;
}) {
  const editing = editId ? alerts.find((a) => a.id === editId) : undefined;
  const sorted = [...alerts].sort((a, b) => Number(!!a.done) - Number(!!b.done) || a.expiry.localeCompare(b.expiry));
  const columns: Column<DatedAlert>[] = [
    { key: "type", label: "Tip", render: (a) => <span className="font-medium">{a.type}</span> },
    { key: "date", label: "Data emiterii", hideBelow: "md", render: (a) => <span className="muted">{fmtDate(a.date)}</span> },
    { key: "expiry", label: "Expiră la", render: (a) => <span className="tabular">{fmtDate(a.expiry)}</span> },
    {
      key: "state",
      label: "Stare",
      render: (a) => {
        const s = alertState(a);
        return (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={s.tone}>{s.label}</Badge>
            {s.days !== null ? <span className="text-[0.8125rem] text-ink-3">{daysLabel(s.days)}</span> : null}
          </span>
        );
      },
    },
    { key: "before", label: "Alertă cu (zile)", hideBelow: "lg", num: true, render: (a) => a.daysBefore },
    ...(showKm ? [{ key: "km", label: "Km", hideBelow: "lg" as const, num: true, render: (a: DatedAlert) => (a.km != null ? a.km.toLocaleString("ro-RO") : "—") }] : []),
    { key: "notes", label: "Observații", hideBelow: "xl", render: (a) => <span className="muted">{a.notes || "—"}</span> },
    {
      key: "actions",
      label: "",
      render: (a) => (
        <span className="flex items-center justify-end gap-1.5">
          <ActionButton action={toggle} fields={{ id, alertId: a.id }} className="a-btn a-btn-sm a-btn-ghost" title={a.done ? "Redeschide" : "Marchează rezolvat"}>
            {a.done ? <RotateCcw size={14} /> : <Check size={14} />}
            <span className="max-sm:sr-only">{a.done ? "Redeschide" : "Rezolvat"}</span>
          </ActionButton>
          <Link href={`${tabHref}&alert=${a.id}`} className="a-btn a-btn-sm a-btn-ghost a-btn-icon" aria-label="Modifică alerta">
            <Pencil size={14} />
          </Link>
          <ActionButton action={remove} fields={{ id, alertId: a.id }} confirm="Ștergi alerta?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon">
            <Trash2 size={14} aria-label="Șterge alerta" />
          </ActionButton>
        </span>
      ),
    },
  ];
  const listId = `alert-types-${id}`;
  return (
    <div className="space-y-6">
      <Panel flush title="Alerte / expirări" subtitle="Roșu = expirat, galben = intră în fereastra de avertizare.">
        <DataTable columns={columns} rows={sorted} rowKey={(a) => a.id} empty={<EmptyState title="Nicio alertă setată" text="Adaugă mai jos prima expirare (ITP, asigurări, documente …)." />} />
      </Panel>
      <ActionForm key={editing?.id ?? "new"} action={save} resetOnSuccess className="contents">
        <input type="hidden" name="id" value={id} />
        {editing ? <input type="hidden" name="alertId" value={editing.id} /> : null}
        <Panel title={editing ? "Modifică alerta" : "Adaugă alertă"}>
          <div className="grid grid-cols-12 gap-x-4 gap-y-4">
            <Field label="Tip" name="type" required className="col-span-12 sm:col-span-6 md:col-span-4">
              <input id="type" name="type" list={listId} defaultValue={editing?.type} className="a-input" required />
              <datalist id={listId}>
                {suggestions.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
              <FieldError name="type" />
            </Field>
            <Field label="Data emiterii" name="date" className="col-span-6 md:col-span-2">
              <input id="date" name="date" type="date" defaultValue={editing?.date} className="a-input" />
            </Field>
            <Field label="Data expirării" name="expiry" required className="col-span-6 md:col-span-2">
              <input id="expiry" name="expiry" type="date" defaultValue={editing?.expiry} className="a-input" required />
              <FieldError name="expiry" />
            </Field>
            <Field label="Alertă cu … zile înainte" name="daysBefore" className="col-span-6 md:col-span-2">
              <input id="daysBefore" name="daysBefore" type="number" min={0} defaultValue={editing?.daysBefore ?? 20} className="a-input" />
            </Field>
            {showKm ? (
              <Field label="Km" name="km" className="col-span-6 md:col-span-2">
                <input id="km" name="km" inputMode="numeric" defaultValue={editing?.km} className="a-input" />
              </Field>
            ) : null}
            <Field label="Observații" name="notes" className="col-span-12">
              <input id="notes" name="notes" defaultValue={editing?.notes} className="a-input" />
            </Field>
          </div>
          <div className="mt-4 flex items-center justify-end gap-2">
            {editing ? (
              <Link href={tabHref} className="a-btn">
                Renunță
              </Link>
            ) : null}
            <SubmitButton>{editing ? "Salvează alerta" : "Adaugă alerta"}</SubmitButton>
          </div>
        </Panel>
      </ActionForm>
    </div>
  );
}
