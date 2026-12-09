import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { COUNTRIES, type VendorData } from "@/lib/tms/kinds";
import type { DataWhere, TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { BlockedBadge, firstEmail, firstPhone, RatingStars } from "../parteneri/_shared/PartnerView";

export const metadata: Metadata = { title: "Furnizori" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function VendorsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const rating = one(sp.rating);
  const blocked = one(sp.blocked);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const where: DataWhere = {};
  if (/^[1-5]$/.test(rating)) where.rating = Number(rating);
  if (blocked === "1") where.blocked = true;
  const { rows, total } = await store.list<VendorData>("vendor", {
    search: q || undefined,
    where: Object.keys(where).length ? where : undefined,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    order: "updated_desc",
  });
  const columns: Column<TmsRecord<VendorData>>[] = [
    { key: "name", label: "Denumire", render: (r) => <Link href={`/admin/furnizori/${r.id}`} className="row-link">{r.data.name}</Link> },
    { key: "vat", label: "CUI / CIF", render: (r) => <span className="tabular">{r.data.vatNumber ?? "—"}</span> },
    { key: "city", label: "Localitate", hideBelow: "md", render: (r) => r.data.address.city ?? "—" },
    { key: "country", label: "Țară", hideBelow: "lg", render: (r) => (r.data.address.country ? COUNTRIES[r.data.address.country] ?? r.data.address.country : "—") },
    { key: "phone", label: "Telefon", hideBelow: "lg", render: (r) => <span className="muted">{firstPhone(r.data) ?? "—"}</span> },
    { key: "email", label: "Email", hideBelow: "xl", render: (r) => <span className="muted">{firstEmail(r.data) ?? "—"}</span> },
    { key: "rating", label: "Rating", hideBelow: "sm", render: (r) => <RatingStars rating={r.data.rating} /> },
    { key: "blocked", label: "Blocat", render: (r) => (r.data.blocked ? <BlockedBadge d={r.data} /> : <span className="muted">—</span>) },
  ];
  const add = (
    <Link href="/admin/furnizori/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă furnizor
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Furnizori"
        subtitle="Firmele de la care cumperi servicii și produse (combustibil, service, asigurări, taxe de drum…)."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Parteneri" }, { label: "Furnizori" }]}
        actions={add}
      />
      <Panel flush>
        <FilterBar action="/admin/furnizori" q={q} placeholder="Caută după denumire, CUI, oraș…">
          <FilterSelect name="rating" value={rating} label="Rating" options={[["5", "5 stele"], ["4", "4 stele"], ["3", "3 stele"], ["2", "2 stele"], ["1", "1 stea"]]} />
          <FilterSelect name="blocked" value={blocked} label="Blocat" options={[["1", "Doar blocați"]]} />
        </FilterBar>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} empty={<EmptyState icon={Building2} title={q || rating || blocked ? "Niciun furnizor găsit" : "Niciun furnizor adăugat încă"} text="Adaugă furnizorii de la care primești facturi." action={add} />} />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/furnizori${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
