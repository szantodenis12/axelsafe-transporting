import { DataTable, Panel } from "@/components/admin/kit";
import { ActionButton, ActionForm, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { PAYMENT_METHODS, round2, today } from "@/lib/tms/kinds";
import type { ActionState } from "@/lib/tms/forms";
import type { PayableData } from "./lib";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Formular „Plătește” (facturi transportatori / furnizori). */
export function PayForm({ id, d, action }: { id: string; d: PayableData; action: Action }) {
  const remaining = round2(d.totals.total - d.paid);
  if (remaining <= 0.005) return null;
  return (
    <ActionForm action={action} className="grid grid-cols-2 gap-3" resetOnSuccess>
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="a-field-label" htmlFor="pay-date">Dată plată</label>
        <input id="pay-date" name="date" type="date" defaultValue={today()} className="a-input" required />
      </div>
      <div>
        <label className="a-field-label" htmlFor="pay-amount">Sumă ({d.currency})</label>
        <input id="pay-amount" name="amount" inputMode="decimal" defaultValue={String(remaining).replace(".", ",")} className="a-input" required />
      </div>
      <div className="col-span-2">
        <label className="a-field-label" htmlFor="pay-method">Modalitate</label>
        <select id="pay-method" name="method" defaultValue="transfer" className="a-select">
          {Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="col-span-2">
        <label className="a-field-label" htmlFor="pay-note">Note</label>
        <input id="pay-note" name="note" className="a-input" />
      </div>
      <div className="col-span-2 flex justify-end"><SubmitButton>Înregistrează plata</SubmitButton></div>
    </ActionForm>
  );
}

export function PaymentsPanel({ id, d, deleteAction, title = "Plăți", readOnly = false }: { id: string; d: PayableData; deleteAction: Action; title?: string; readOnly?: boolean }) {
  return (
    <Panel title={title} flush={!!d.payments?.length}>
      {d.payments?.length ? (
        <DataTable
          columns={[
            { key: "d", label: "Dată", render: (p) => fmtDate(p.date) },
            { key: "a", label: "Sumă", num: true, render: (p) => fmtMoney(p.amount, d.currency) },
            { key: "m", label: "Modalitate", hideBelow: "sm", render: (p) => PAYMENT_METHODS[p.method] },
            { key: "n", label: "Note", hideBelow: "md", render: (p) => <span className="muted">{p.note ?? "—"}</span> },
            ...(readOnly ? [] : [{ key: "x", label: "", render: (p: NonNullable<PayableData["payments"]>[number]) => <ActionButton action={deleteAction} fields={{ id, paymentId: p.id }} confirm="Ștergi această plată?" className="a-btn a-btn-sm a-btn-ghost text-ink-3">Șterge</ActionButton> }]),
          ]}
          rows={d.payments}
          rowKey={(p) => p.id}
        />
      ) : (
        <p className="text-[0.875rem] text-ink-3">Nicio plată înregistrată.</p>
      )}
    </Panel>
  );
}

/** Încărcare document primit (PDF / XML / imagine) + link către cel existent. */
export function FilePanel({ id, file, action, title = "Document primit", readOnly = false }: { id: string; file?: { path: string; name: string }; action: Action; title?: string; readOnly?: boolean }) {
  return (
    <Panel title={title}>
      {file ? (
        <p className="mb-3 text-[0.875rem]">
          <a className="underline" href={`/admin/fisiere?path=${encodeURIComponent(file.path)}`} target="_blank" rel="noreferrer">{file.name}</a>
        </p>
      ) : (
        <p className="mb-3 text-[0.875rem] text-ink-3">Nu există document încărcat.</p>
      )}
      {readOnly ? null : <ActionForm action={action} className="space-y-3" resetOnSuccess>
        <input type="hidden" name="id" value={id} />
        <div>
          <label className="a-field-label" htmlFor="file">{file ? "Înlocuiește documentul" : "Încarcă documentul"}</label>
          <input id="file" name="file" type="file" accept=".pdf,.xml,.jpg,.jpeg,.png,.webp,.heic" className="a-input" required />
          <p className="a-field-hint">PDF, XML sau imagine, maxim 20 MB.</p>
        </div>
        <div className="flex justify-end"><SubmitButton>Încarcă</SubmitButton></div>
      </ActionForm>}
    </Panel>
  );
}
