import type { Metadata } from "next";
import Link from "next/link";
import { DownloadCloud, Plus, Truck } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { COUNTRIES, FLEET_TYPES, type CarrierData } from "@/lib/tms/kinds";
import type { DataWhere, TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { BlockedBadge, firstEmail, firstPhone, RatingStars } from "../parteneri/_shared/PartnerView";
import { expiryState } from "../parteneri/_shared/expiry";
import { importCarriersFromLeads } from "./actions";

export const metadata: Metadata = { title: "Transportatori" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;


export default async function CarriersPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const rating = one(sp.rating);
  const blocked = one(sp.blocked);
  const fleet = one(sp.fleet);
  const country = one(sp.country);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const where: DataWhere = {};
  if (/^[1-5]$/.test(rating)) where.rating = Number(rating);
  if (blocked === "1") where.blocked = true;
  // fleet type / country live in arrays: filter after loading (carriers are a few hundred at most)
  const base = await store.list<CarrierData>("carrier", { search: q || undefined, where: Object.keys(where).length ? where : undefined, limit: 2000, order: "updated_desc" });
  const filtered = base.rows.filter((r) => (!fleet || r.data.fleetTypes?.includes(fleet)) && (!country || r.data.countries?.includes(country)));
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const isFiltered = Boolean(q || rating || blocked || fleet || country);

  const columns: Column<TmsRecord<CarrierData>>[] = [
    {
      key: "name",
      label: "Denumire",
      render: (r) => {
        const ex = expiryState(r.data);
        return (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Link href={`/admin/transportatori/${r.id}`} className="row-link">
              {r.data.name}
            </Link>
            {r.data.isOwnCompany ? <Badge tone="teal">Flotă proprie</Badge> : null}
            {ex ? <Badge tone={ex === "expired" ? "red" : "amber"}>{ex === "expired" ? "Document expirat" : "Expiră curând"}</Badge> : null}
          </span>
        );
      },
    },
    { key: "vat", label: "CUI / CIF", render: (r) => <span className="tabular">{r.data.vatNumber ?? "—"}</span> },
    { key: "fleet", label: "Flotă", hideBelow: "lg", render: (r) => <span className="muted">{r.data.fleetTypes?.slice(0, 3).join(", ") || "—"}{(r.data.fleetTypes?.length ?? 0) > 3 ? "…" : ""}</span> },
    { key: "city", label: "Localitate", hideBelow: "md", render: (r) => r.data.address.city ?? "—" },
    { key: "country", label: "Țară", hideBelow: "lg", render: (r) => (r.data.address.country ? COUNTRIES[r.data.address.country] ?? r.data.address.country : "—") },
    { key: "phone", label: "Telefon", hideBelow: "lg", render: (r) => <span className="muted">{firstPhone(r.data) ?? "—"}</span> },
    { key: "email", label: "Email", hideBelow: "xl", render: (r) => <span className="muted">{firstEmail(r.data) ?? "—"}</span> },
    { key: "rating", label: "Rating", hideBelow: "sm", render: (r) => <RatingStars rating={r.data.rating} /> },
    { key: "blocked", label: "Blocat", render: (r) => (r.data.blocked ? <BlockedBadge d={r.data} /> : <span className="muted">—</span>) },
  ];

  const add = (
    <Link href="/admin/transportatori/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă transportator
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Transportatori"
        subtitle="Firmele de transport cu care lucrezi, cu flota, asigurările și documentele lor."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Parteneri" }, { label: "Transportatori" }]}
        actions={
          <>
            <ActionButton action={importCarriersFromLeads} className="a-btn" confirm="Creezi fișe de transportator din înscrierile aprobate de pe site?">
              <DownloadCloud size={15} /> Importă din înscrierile de pe site
            </ActionButton>
            {add}
          </>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/transportatori" q={q} placeholder="Caută după denumire, CUI, oraș, persoană…">
          <FilterSelect name="fleet" value={fleet} label="Flotă" options={FLEET_TYPES.map((t) => [t, t] as [string, string])} />
          <FilterSelect name="country" value={country} label="Țară frecventată" options={COUNTRIES} />
          <FilterSelect name="rating" value={rating} label="Rating" options={[["5", "5 stele"], ["4", "4 stele"], ["3", "3 stele"], ["2", "2 stele"], ["1", "1 stea"]]} />
          <FilterSelect name="blocked" value={blocked} label="Blocat" options={[["1", "Doar blocați"]]} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Truck} title={isFiltered ? "Niciun transportator găsit" : "Niciun transportator adăugat încă"} text="Adaugă un transportator sau importă-i pe cei aprobați din formularul de pe site." action={add} />}
        />
        <Pagination total={filtered.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/transportatori${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
