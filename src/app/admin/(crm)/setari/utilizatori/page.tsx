import type { Metadata } from "next";
import { ShieldCheck, Users } from "lucide-react";
import { Badge, DataTable, EmptyState, Notice, PageHeader, Panel, type Column } from "@/components/admin/kit";
import { fmtDateTime } from "@/lib/tms/format";
import { getUserRepository } from "@/lib/leads/repository";
import { ROLE_LABEL } from "@/lib/leads/labels";
import type { AdminUser } from "@/lib/leads/types";
import { tms } from "@/lib/tms/store";
import { effectiveOwnerIds } from "@/lib/admin/owner";
import { SetariTabs } from "../SetariTabs";
import { CreateUserForm, EditUserForm, ResetPasswordForm } from "./UserForms";

export const metadata: Metadata = { title: "Utilizatori" };

export default async function UtilizatoriPage() {
  const { user } = await tms();
  const isAdmin = user.role === "admin" || user.fallback;
  const repo = isAdmin ? await getUserRepository() : null;
  const users = repo ? await repo.list() : [];
  const owners = effectiveOwnerIds(users.filter((u) => u.active));

  const columns: Column<AdminUser>[] = [
    { key: "name", label: "Nume", render: (u) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink">{u.name}</span>
          {owners.has(u.id) ? <Badge tone="amber"><ShieldCheck size={12} aria-hidden className="mr-1 inline" />Cont principal</Badge> : null}
        </span>
      ) },
    { key: "email", label: "E-mail", hideBelow: "md", render: (u) => <span className="muted">{u.email}</span> },
    { key: "role", label: "Rol", render: (u) => <Badge tone={u.role === "admin" ? "violet" : "blue"}>{ROLE_LABEL[u.role]}</Badge> },
    { key: "active", label: "Status", render: (u) => <Badge tone={u.active ? "green" : "grey"}>{u.active ? "Activ" : "Dezactivat"}</Badge> },
    { key: "last", label: "Ultima logare", hideBelow: "lg", render: (u) => <span className="muted">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—"}</span> },
    { key: "edit", label: "Modifică rolul / statusul", render: (u) => <EditUserForm id={u.id} role={u.role} active={u.active} self={u.id === user.id} owner={owners.has(u.id)} canSetOwner={user.isOwner} locked={!user.isOwner && owners.has(u.id)} /> },
    { key: "pw", label: "Parolă", render: (u) => (!user.isOwner && owners.has(u.id) ? <span className="muted">—</span> : <ResetPasswordForm id={u.id} name={u.name} />) },
  ];

  return (
    <>
      <PageHeader
        title="Utilizatori"
        subtitle="Conturile care se pot autentifica în platformă."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Utilizatori" }]}
      />
      <SetariTabs active="utilizatori" />
      {!isAdmin ? (
        <Notice tone="amber" title="Acces restricționat">Doar administratorii pot gestiona utilizatorii.</Notice>
      ) : !repo ? (
        <Notice tone="amber" title="Utilizatorii nu sunt disponibili">
          Nu este configurat un depozit de utilizatori. Setează SUPABASE_URL și SUPABASE_SERVICE_ROLE_KEY (sau LEADS_DRIVER=local în dezvoltare).
        </Notice>
      ) : (
        <div className="space-y-6">
          {user.fallback ? (
            <Notice tone="blue" title="Autentificare cu parola comună">
              Te-ai autentificat cu parola comună. De îndată ce adaugi primul utilizator activ, parola comună nu mai funcționează și te autentifici cu e-mail și parolă.
            </Notice>
          ) : null}
          <Notice tone="blue" title="Cont principal">
            Comenzile finalizate și facturile plătite / trimise în e-Factura pot fi modificate doar de conturile principale. Dacă nu este marcat niciun cont, primul administrator creat este cont principal.
            {user.isOwner ? null : " Doar un cont principal poate desemna alte conturi principale."}
          </Notice>
          <Panel title="Utilizatori" flush>
            <DataTable columns={columns} rows={users} rowKey={(u) => u.id} empty={<EmptyState icon={Users} title="Niciun utilizator încă" text="Adaugă primul utilizator mai jos." />} />
          </Panel>
          <Panel title="Adaugă utilizator" subtitle="Dacă nu scrii o parolă, se generează una și se afișează o singură dată." flush>
            <CreateUserForm canSetOwner={user.isOwner} />
          </Panel>
        </div>
      )}
    </>
  );
}
