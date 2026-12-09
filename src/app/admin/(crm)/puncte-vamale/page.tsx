import type { Metadata } from "next";
import Link from "next/link";
import { Landmark, Plus } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { COUNTRIES, type CustomsData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";

export const metadata: Metadata = { title: "Puncte vamale" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function CustomsListPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const country = one(sp.country);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows, total } = await store.list<CustomsData>("customs", { search: q || undefined, where: country ? { country } : undefined, limit: PER_PAGE, offset: (page - 1) * PER_PAGE, order: "updated_desc" });
  const columns: Column<TmsRecord<CustomsData>>[] = [
    { key: "name", label: "Denumire", render: (r) => <Link href={`/admin/puncte-vamale/${r.id}`} className="row-link">{r.data.name}</Link> },
    { key: "code", label: "Cod", render: (r) => <span className="tabular">{r.data.code ?? "—"}</span> },
    { key: "address", label: "Adresă", hideBelow: "md", render: (r) => [r.data.address, [r.data.postalCode, r.data.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") },
    { key: "country", label: "Țară", render: (r) => (r.data.country ? COUNTRIES[r.data.country] ?? r.data.country : "—") },
    { key: "contact", label: "Contact", hideBelow: "lg", render: (r) => <span className="muted">{[r.data.phone, r.data.email].filter(Boolean).join(" · ") || "—"}</span> },
    { key: "schedule", label: "Program", hideBelow: "lg", render: (r) => <span className="muted">{r.data.schedule ?? "—"}</span> },
  ];
  const add = (
    <Link href="/admin/puncte-vamale/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă punct vamal
    </Link>
  );
  return (
    <>
      <PageHeader title="Puncte vamale" subtitle="Birourile vamale folosite la comenzi. Le alegi direct la oprirea de vămuire." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Parteneri" }, { label: "Puncte vamale" }]} actions={add} />
      <Panel flush>
        <FilterBar action="/admin/puncte-vamale" q={q} placeholder="Caută după denumire, cod, oraș…">
          <FilterSelect name="country" value={country} label="Țară" options={COUNTRIES} />
        </FilterBar>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} empty={<EmptyState icon={Landmark} title={q || country ? "Niciun punct vamal găsit" : "Niciun punct vamal adăugat încă"} text="Adaugă punctele vamale folosite des." action={add} />} />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/puncte-vamale${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
