"use client";

/**
 * Client half of the admin kit: forms bound to server actions, submit / confirm buttons, repeatable rows, print.
 *
 *   <ActionForm action={saveOrder}> … inputs … <SubmitButton>Salvează</SubmitButton> </ActionForm>
 *
 * The action signature is (prev: ActionState, fd: FormData) => Promise<ActionState> (see lib/tms/forms.ts).
 * Returning { redirectTo } navigates after success; { message } shows a toast; { fieldErrors } marks inputs.
 */
import { useRouter } from "next/navigation";
import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Check, Loader2, Plus, Printer, Trash2, X } from "lucide-react";
import type { ActionState } from "@/lib/tms/forms";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const FormCtx = createContext<ActionState>({});
/** Field errors of the closest <ActionForm>. */
export const useFormState = () => useContext(FormCtx);

export function ActionForm({ action, children, className = "", resetOnSuccess = false, id }: { action: Action; children: ReactNode; className?: string; resetOnSuccess?: boolean; id?: string }) {
  const [state, formAction] = useActionState(action, {} as ActionState);
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && state.redirectTo) router.push(state.redirectTo);
    else if (state.ok) {
      router.refresh();
      if (resetOnSuccess) ref.current?.reset();
    }
  }, [state, router, resetOnSuccess]);
  return (
    <FormCtx.Provider value={state}>
      <form ref={ref} id={id} action={formAction} className={className} noValidate>
        {state.error ? (
          <div role="alert" className="mb-4 rounded-xl border px-4 py-3 text-[0.875rem]" style={{ background: "var(--tone-red-bg)", color: "var(--tone-red-fg)", borderColor: "color-mix(in srgb, var(--tone-red-solid) 30%, transparent)" }}>
            {state.error}
          </div>
        ) : null}
        {children}
        {state.ok && state.message ? <Toast key={JSON.stringify(state)} text={state.message} /> : null}
      </form>
    </FormCtx.Provider>
  );
}

export function Toast({ text }: { text: string }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 3200);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div role="status" className="a-pop fixed bottom-6 right-6 z-[60] flex items-center gap-2.5 px-4 py-3 text-[0.875rem] text-ink">
      <span className="grid h-6 w-6 place-items-center rounded-full" style={{ background: "var(--tone-green-bg)", color: "var(--tone-green-fg)" }}>
        <Check size={14} strokeWidth={2.2} />
      </span>
      {text}
      <button type="button" onClick={() => setShow(false)} className="ml-2 text-ink-3 hover:text-ink" aria-label="Închide">
        <X size={14} />
      </button>
    </div>
  );
}

export function SubmitButton({ children, className = "a-btn a-btn-primary", name, value, formAction }: { children: ReactNode; className?: string; name?: string; value?: string; formAction?: (fd: FormData) => void }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value} formAction={formAction} aria-busy={pending}>
      {pending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

/** Error text for an input of the surrounding ActionForm. */
export function FieldError({ name }: { name: string }) {
  const s = useFormState();
  const e = s.fieldErrors?.[name];
  return e ? <p className="a-field-error">{e}</p> : null;
}

/**
 * One-click action button (delete, status change, duplicate …) — its own tiny form.
 * `confirm` asks before submitting. Hidden `fields` are posted along.
 */
export function ActionButton({ action, children, className = "a-btn a-btn-sm", confirm, fields, title }: { action: Action; children: ReactNode; className?: string; confirm?: string; fields?: Record<string, string>; title?: string }) {
  const [state, formAction] = useActionState(action, {} as ActionState);
  const router = useRouter();
  useEffect(() => {
    if (state.ok && state.redirectTo) router.push(state.redirectTo);
    else if (state.ok) router.refresh();
    else if (state.error) window.alert(state.error);
  }, [state, router]);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className="contents"
    >
      {fields ? Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
      <SubmitButton className={className}>
        <span title={title} className="inline-flex items-center gap-2">
          {children}
        </span>
      </SubmitButton>
      {state.ok && state.message ? <Toast key={JSON.stringify(state)} text={state.message} /> : null}
    </form>
  );
}

/** Select that submits its form on change (status quick-switch, filters). */
export function AutoSubmitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}

/**
 * Repeatable rows (cargo, stops, invoice lines, contacts …). Keeps stable keys; the caller renders each row with
 * indexed input names: name={`stops.${i}.city`}.
 */
let ROW_SEQ = 0;
const nextKey = () => ++ROW_SEQ;

export function useRepeater<T>(initial: T[], blank: () => T) {
  const [items, setItems] = useState(() => (initial.length ? initial : [blank()]).map((v) => ({ key: nextKey(), value: v })));
  return {
    items,
    add: (v?: T) => setItems((xs) => [...xs, { key: nextKey(), value: v ?? blank() }]),
    remove: (key: number) => setItems((xs) => (xs.length > 1 ? xs.filter((x) => x.key !== key) : xs)),
    update: (key: number, v: Partial<T>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, value: { ...x.value, ...v } } : x))),
    move: (key: number, dir: -1 | 1) =>
      setItems((xs) => {
        const i = xs.findIndex((x) => x.key === key);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= xs.length) return xs;
        const copy = [...xs];
        [copy[i], copy[j]] = [copy[j], copy[i]];
        return copy;
      }),
    setAll: (vs: T[]) => setItems(vs.map((v) => ({ key: nextKey(), value: v }))),
  };
}

export function AddRowButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="a-btn a-btn-sm">
      <Plus size={14} aria-hidden /> {children}
    </button>
  );
}
export function RemoveRowButton({ onClick, label = "Șterge rândul" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="a-btn a-btn-sm a-btn-ghost a-btn-icon text-ink-3 hover:text-[var(--tone-red-fg)]" aria-label={label} title={label}>
      <Trash2 size={15} />
    </button>
  );
}

export function PrintButton({ label = "Printează / salvează PDF" }: { label?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="a-btn a-btn-primary no-print">
      <Printer size={15} aria-hidden /> {label}
    </button>
  );
}

/** Copies text to the clipboard with a short confirmation. */
export function CopyText({ text, label = "Copiază" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="a-btn a-btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
    >
      {done ? <Check size={14} /> : null} {done ? "Copiat" : label}
    </button>
  );
}
