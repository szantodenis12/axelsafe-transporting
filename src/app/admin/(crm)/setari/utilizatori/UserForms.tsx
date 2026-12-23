"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { CopyText, SubmitButton } from "@/components/admin/kit/client";
import { ROLE_LABEL } from "@/lib/leads/labels";
import { USER_ROLES, type UserRole } from "@/lib/leads/schema";
import { createUser, resetUserPassword, updateUser, type UserActionState } from "./actions";

const ROLE_HINT: Record<UserRole, string> = {
  admin: "Acces complet, inclusiv utilizatori și setări.",
  dispatcher: "Acces la toată platforma, fără gestionarea utilizatorilor.",
  accounting: "Vede doar partea financiară: facturi, încasări, e-Factura, rapoarte financiare, curs valutar.",
};

function Result({ state }: { state: UserActionState }) {
  if (state.error) {
    return (
      <p role="alert" className="mt-3 rounded-xl border px-3 py-2 text-[0.8125rem]" style={{ background: "var(--tone-red-bg)", color: "var(--tone-red-fg)", borderColor: "color-mix(in srgb, var(--tone-red-solid) 30%, transparent)" }}>
        {state.error}
      </p>
    );
  }
  if (!state.ok) return null;
  return (
    <div role="status" className="mt-3 rounded-xl border px-3 py-3 text-[0.875rem]" style={{ background: "var(--tone-green-bg)", color: "var(--tone-green-fg)", borderColor: "color-mix(in srgb, var(--tone-green-solid) 30%, transparent)" }}>
      <p className="font-medium">{state.message}</p>
      {state.password ? (
        <>
          <p className="mt-1">Parola, afișată o singură dată (trimite-o privat):</p>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-[var(--a-panel-solid)] px-2 py-1 font-mono text-ink">{state.password}</code>
            <CopyText text={state.password} />
          </p>
        </>
      ) : null}
    </div>
  );
}

export function CreateUserForm({ canSetOwner = false }: { canSetOwner?: boolean }) {
  const [state, action] = useActionState<UserActionState, FormData>(createUser, {});
  const router = useRouter();
  const [role, setRole] = useState<UserRole>("dispatcher");
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);
  const err = (k: string) => (state.fieldErrors?.[k] ? <p className="a-field-error">{state.fieldErrors[k]}</p> : null);
  return (
    <form action={action} noValidate>
      <div className="grid grid-cols-12 gap-x-4 gap-y-4 p-5">
        <div className="col-span-12 md:col-span-3">
          <label className="a-field-label" htmlFor="u-name">Nume</label>
          <input id="u-name" name="name" className="a-input" autoComplete="off" />
          {err("name")}
        </div>
        <div className="col-span-12 md:col-span-3">
          <label className="a-field-label" htmlFor="u-email">E-mail</label>
          <input id="u-email" name="email" type="email" className="a-input" autoComplete="off" />
          {err("email")}
        </div>
        <div className="col-span-12 sm:col-span-6 md:col-span-2">
          <label className="a-field-label" htmlFor="u-role">Rol</label>
          <select id="u-role" name="role" value={role} onChange={(e) => setRole(USER_ROLES.find((r) => r === e.target.value) ?? "dispatcher")} className="a-select">
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]}</option>
            ))}
          </select>
          <p className="a-field-hint">{ROLE_HINT[role]}</p>
          {err("role")}
        </div>
        <div className="col-span-12 sm:col-span-6 md:col-span-4">
          <label className="a-field-label" htmlFor="u-pass">Parolă (opțional)</label>
          <input id="u-pass" name="password" className="a-input font-mono" autoComplete="new-password" />
          <p className="a-field-hint">Lasă gol pentru o parolă generată. Minim 10 caractere dacă o scrii tu.</p>
          {err("password")}
        </div>
        {canSetOwner ? (
          <div className="col-span-12">
            <label className="flex items-center gap-2 text-[0.875rem] text-ink-2">
              <input type="checkbox" name="owner" className="a-check" /> Cont principal (poate modifica comenzile și facturile finalizate)
            </label>
          </div>
        ) : null}
        <div className="col-span-12">
          <SubmitButton>Adaugă utilizator</SubmitButton>
          <Result state={state} />
        </div>
      </div>
    </form>
  );
}

export function EditUserForm({ id, role, active, self, owner, canSetOwner, locked }: { id: string; role: UserRole; active: boolean; self: boolean; owner: boolean; canSetOwner: boolean; locked: boolean }) {
  const [state, action] = useActionState<UserActionState, FormData>(updateUser, {});
  const router = useRouter();
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);
  if (locked) return <span className="muted text-[0.8125rem]">Doar un cont principal poate modifica acest cont.</span>;
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <select name="role" defaultValue={role} className="a-select a-input-sm w-auto" aria-label="Rol">
        {USER_ROLES.map((r) => (
          <option key={r} value={r}>{ROLE_LABEL[r]}</option>
        ))}
      </select>
      <label className="flex items-center gap-1.5 text-[0.8125rem] text-ink-2">
        <input type="checkbox" name="active" defaultChecked={active} className="a-check" disabled={self} /> Activ
        {self ? <input type="hidden" name="active" value="on" /> : null}
      </label>
      {canSetOwner ? (
        <label className="flex items-center gap-1.5 text-[0.8125rem] text-ink-2">
          <input type="checkbox" name="owner" defaultChecked={owner} className="a-check" /> Cont principal
        </label>
      ) : null}
      <SubmitButton className="a-btn a-btn-sm">Salvează</SubmitButton>
      {state.error ? <span role="alert" className="basis-full text-[0.8125rem]" style={{ color: "var(--tone-red-fg)" }}>{state.error}</span> : null}
    </form>
  );
}

export function ResetPasswordForm({ id, name }: { id: string; name: string }) {
  const [state, action] = useActionState<UserActionState, FormData>(resetUserPassword, {});
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Generezi o parolă nouă pentru ${name}? Parola veche nu va mai funcționa.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="a-btn a-btn-sm">
        <KeyRound size={14} aria-hidden /> Resetează parola
      </SubmitButton>
      <Result state={state} />
    </form>
  );
}
