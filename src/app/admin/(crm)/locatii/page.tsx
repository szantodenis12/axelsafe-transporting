import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, MapPinned, Plus } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { COUNTRIES, type LocationData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { mapsUrl } from "@/lib/tms/maps";
import { tms } from "@/lib/tms/store";

export const metadata: Metadata = { title: "Locații salvate" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

/** Reference list page: filter bar (GET) + table + pagination. */
export default async function LocationsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const country = one(sp.country);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows, total } = await store.list<LocationData>("location", {
    search: q || undefined,
    where: country ? { country } : undefined,
    limit: PER_PAGE,
    offset: (page - 1) * PER_PAGE,
    order: "updated_desc",
  });

  const columns: Column<TmsRecord<LocationData>>[] = [
    {
      key: "company",
      label: "Companie / Centru logistic",
      render: (r) => (
        <Link href={`/admin/locatii/${r.id}`} className="row-link">
          {r.data.company || "—"}
        </Link>
      ),
    },
    { key: "address", label: "Adresă", render: (r) => `${r.data.address}, ${r.data.postalCode ? `${r.data.postalCode} ` : ""}${r.data.city}` },
    { key: "country", label: "Țară", render: (r) => COUNTRIES[r.data.country] ?? r.data.country },
    { key: "contact", label: "Persoană de contact", hideBelow: "md", render: (r) => <span className="muted">{[r.data.contact, r.data.phone].filter(Boolean).join(" · ") || "—"}</span> },
    { key: "gps", label: "Coordonate GPS", hideBelow: "lg", render: (r) => <span className="muted tabular">{r.data.gps ?? "—"}</span> },
    {
      key: "map",
      label: "Hartă",
      render: (r) => (
        <a href={mapsUrl(r.data)} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-sm" title={r.data.gps ? "Deschide punctul GPS în Google Maps" : "Caută adresa în Google Maps"}>
          <MapPinned size={14} aria-hidden /> Deschide în Maps
        </a>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Locații salvate"
        subtitle="Locurile de încărcare și descărcare folosite des. Le alegi direct în comenzi și cotații."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Evidențe" }, { label: "Locații salvate" }]}
        actions={
          <Link href="/admin/locatii/noua" className="a-btn a-btn-primary">
            <Plus size={15} /> Adaugă locație
          </Link>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/locatii" q={q} placeholder="Caută după companie, oraș, adresă…">
          <FilterSelect name="country" value={country} label="Țară" options={Object.entries(COUNTRIES)} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={MapPin}
              title={q || country ? "Nicio locație găsită" : "Nicio locație salvată încă"}
              text="Adaugă locațiile folosite des, ca să nu le mai scrii de fiecare dată în comenzi."
              action={
                <Link href="/admin/locatii/noua" className="a-btn a-btn-primary">
                  <Plus size={15} /> Adaugă locație
                </Link>
              }
            />
          }
        />
        <Pagination total={total} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/locatii${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
