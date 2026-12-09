import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Users } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { COUNTRIES, type ClientData } from "@/lib/tms/kinds";
import type { DataWhere, TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { BlockedBadge, firstEmail, firstPhone, RatingStars } from "../parteneri/_shared/PartnerView";

export const metadata: Metadata = { title: "Clienți" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function ClientsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const rating = one(sp.rating);
  const blocked = one(sp.blocked);
  const prospect = one(sp.prospect);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const where: DataWhere = {};
  if (/^[1-5]$/.test(rating)) where.rating = Number(rating);
  if (blocked === "1") where.blocked = true;
  if (prospect === "1") where.prospect = true;
  const { rows, total } = await store.list<ClientData>("client", {
    search: q || undefined,
    where: Object.keys(where).length ? where : undefined,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    order: "updated_desc",
  });
  const filtered = Boolean(q || rating || blocked || prospect);

  const columns: Column<TmsRecord<ClientData>>[] = [
    {
      key: "name",
      label: "Denumire",
      render: (r) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <Link href={`/admin/clienti/${r.id}`} className="row-link">
            {r.data.name}
          </Link>
          {r.data.prospect ? <Badge tone="violet">Prospect</Badge> : null}
        </span>
      ),
    },
    { key: "vat", label: "CUI / CIF", render: (r) => <span className="tabular">{r.data.vatNumber ?? "—"}</span> },
    { key: "city", label: "Localitate", hideBelow: "md", render: (r) => r.data.address.city ?? "—" },
    { key: "country", label: "Țară", hideBelow: "lg", render: (r) => (r.data.address.country ? COUNTRIES[r.data.address.country] ?? r.data.address.country : "—") },
    { key: "phone", label: "Telefon", hideBelow: "lg", render: (r) => <span className="muted">{firstPhone(r.data) ?? "—"}</span> },
    { key: "email", label: "Email", hideBelow: "xl", render: (r) => <span className="muted">{firstEmail(r.data) ?? "—"}</span> },
    { key: "rating", label: "Rating", hideBelow: "sm", render: (r) => <RatingStars rating={r.data.rating} /> },
    { key: "blocked", label: "Blocat", render: (r) => (r.data.blocked ? <BlockedBadge d={r.data} /> : <span className="muted">—</span>) },
  ];

  const add = (
    <Link href="/admin/clienti/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă client
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Clienți"
        subtitle="Firmele pentru care transporți. Din fișa clientului vezi comenzile, facturile și soldul."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Parteneri" }, { label: "Clienți" }]}
        actions={add}
      />
      <Panel flush>
        <FilterBar action="/admin/clienti" q={q} placeholder="Caută după denumire, CUI, oraș, persoană…">
          <FilterSelect name="rating" value={rating} label="Rating" options={[["5", "5 stele"], ["4", "4 stele"], ["3", "3 stele"], ["2", "2 stele"], ["1", "1 stea"]]} />
          <FilterSelect name="blocked" value={blocked} label="Blocat" options={[["1", "Doar blocați"]]} />
          <FilterSelect name="prospect" value={prospect} label="Prospect" options={[["1", "Doar prospecți"]]} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Users} title={filtered ? "Niciun client găsit" : "Niciun client adăugat încă"} text="Adaugă primul client sau verifică un CUI la ANAF și adaugă-l direct." action={add} />}
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/clienti${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
