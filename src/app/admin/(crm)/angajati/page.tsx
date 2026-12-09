import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { EMPLOYEE_TYPES, type DriverData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { alertState, daysLabel, nextAlert } from "../flota/shared";

export const metadata: Metadata = { title: "Angajați" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function EmployeesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const type = one(sp.type);
  const active = one(sp.active);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows, total } = await store.list<DriverData>("driver", {
    search: q || undefined,
    where: type ? { type } : undefined,
    status: active === "1" ? "active" : active === "0" ? "inactive" : undefined,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    order: "updated_desc",
  });

  const columns: Column<TmsRecord<DriverData>>[] = [
    {
      key: "name",
      label: "Nume",
      render: (r) => (
        <Link href={`/admin/angajati/${r.id}`} className="row-link">
          {r.data.name}
        </Link>
      ),
    },
    { key: "type", label: "Funcție", render: (r) => r.data.type },
    { key: "phone", label: "Telefon", hideBelow: "md", render: (r) => <span className="muted">{r.data.phone ?? "—"}</span> },
    {
      key: "licence",
      label: "Permis",
      hideBelow: "lg",
      render: (r) => {
        const e = r.data.licence?.expiry;
        if (!e) return <span className="muted">—</span>;
        const s = alertState({ expiry: e, daysBefore: 30 });
        return (
          <span className="inline-flex items-center gap-2">
            <Badge tone={s.tone}>{fmtDate(e)}</Badge>
          </span>
        );
      },
    },
    {
      key: "alert",
      label: "Următoarea expirare",
      render: (r) => {
        const a = nextAlert(r.data.alerts);
        if (!a) return <span className="muted">—</span>;
        const s = alertState(a);
        return (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={s.tone}>{a.type}</Badge>
            <span className="text-[0.8125rem] text-ink-3">
              {fmtDate(a.expiry)} · {daysLabel(s.days)}
            </span>
          </span>
        );
      },
    },
    { key: "active", label: "Status", render: (r) => <Badge tone={r.data.active ? "green" : "grey"}>{r.data.active ? "Activ" : "Inactiv"}</Badge> },
  ];

  const add = (
    <Link href="/admin/angajati/nou" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă angajat
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Angajați"
        subtitle="Șoferi și personal, cu permisele și documentele care expiră."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Angajați" }]}
        actions={add}
      />
      <Panel flush>
        <FilterBar action="/admin/angajati" q={q} placeholder="Caută după nume, telefon…">
          <FilterSelect name="type" value={type} label="Funcție" options={[...EMPLOYEE_TYPES].map((t) => [t, t] as [string, string])} />
          <FilterSelect name="active" value={active} label="Status" options={[["1", "Activ"], ["0", "Inactiv"]]} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Users} title={q || type || active ? "Niciun angajat găsit" : "Niciun angajat adăugat"} text="Adaugă șoferii ca să le urmărești permisul și celelalte expirări." action={add} />}
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/angajati${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
