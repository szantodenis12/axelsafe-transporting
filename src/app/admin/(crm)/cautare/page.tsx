import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/admin/kit";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import type { CarrierInvoiceData, CmrData, InvoiceData, LocationData, OrderData, PartnerBase, QuoteData, VehicleData, VendorInvoiceData } from "@/lib/tms/kinds";
import { routeLabel } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsKind, TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "Căutare" };

type SP = Promise<Record<string, string | string[] | undefined>>;

type Group = { kind: TmsKind; label: string; path: string; statusKind?: string; sub: (r: TmsRecord<never>) => string };
const asSub = <T,>(fn: (r: TmsRecord<T>) => string) => fn as unknown as (r: TmsRecord<never>) => string;

const GROUPS: Group[] = [
  { kind: "order", label: "Comenzi", path: "/admin/comenzi", statusKind: "order", sub: asSub<OrderData>((r) => `${fmtDate(r.data.date)} · ${r.data.stops?.length ? `${routeLabel(r.data.stops).from} → ${routeLabel(r.data.stops).to}` : "fără rută"}`) },
  { kind: "quote", label: "Cotații", path: "/admin/cotatii", statusKind: "quote", sub: asSub<QuoteData>((r) => [r.data.clientName, fmtDate(r.data.date)].filter(Boolean).join(" · ")) },
  { kind: "invoice", label: "Facturi clienți", path: "/admin/facturi", statusKind: "invoice", sub: asSub<InvoiceData>((r) => `${r.data.partnerName ?? ""} · ${fmtMoney(r.data.totals?.total, r.data.currency)}`) },
  { kind: "carrier_invoice", label: "Facturi transportatori", path: "/admin/facturi-transportatori", statusKind: "carrier_invoice", sub: asSub<CarrierInvoiceData>((r) => `${r.data.partnerName ?? ""} · ${fmtMoney(r.data.totals?.total, r.data.currency)}`) },
  { kind: "vendor_invoice", label: "Facturi furnizori", path: "/admin/facturi-furnizori", statusKind: "vendor_invoice", sub: asSub<VendorInvoiceData>((r) => `${r.data.partnerName ?? ""} · ${fmtMoney(r.data.totals?.total, r.data.currency)}`) },
  { kind: "client", label: "Clienți", path: "/admin/clienti", sub: asSub<PartnerBase>((r) => [r.data.vatNumber, r.data.address?.city].filter(Boolean).join(" · ")) },
  { kind: "carrier", label: "Transportatori", path: "/admin/transportatori", sub: asSub<PartnerBase>((r) => [r.data.vatNumber, r.data.address?.city].filter(Boolean).join(" · ")) },
  { kind: "vendor", label: "Furnizori", path: "/admin/furnizori", sub: asSub<PartnerBase>((r) => [r.data.vatNumber, r.data.address?.city].filter(Boolean).join(" · ")) },
  { kind: "vehicle", label: "Vehicule (număr de înmatriculare)", path: "/admin/flota", statusKind: "vehicle", sub: asSub<VehicleData>((r) => [r.data.make, r.data.type].filter(Boolean).join(" · ")) },
  { kind: "location", label: "Locații salvate", path: "/admin/locatii", sub: asSub<LocationData>((r) => `${r.data.address}, ${r.data.city}`) },
  { kind: "cmr", label: "CMR", path: "/admin/cmr", sub: asSub<CmrData>((r) => [r.data.sender?.name, r.data.consignee?.name].filter(Boolean).join(" → ")) },
];

const titleOf = (r: TmsRecord<Record<string, unknown>>) => r.number || r.title || (typeof r.data.name === "string" ? r.data.name : "") || (typeof r.data.plate === "string" ? r.data.plate : "") || r.id.slice(0, 8);

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const raw = sp.q;
  const q = ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim().slice(0, 80);
  const { store } = await tms();

  const results = q.length >= 2 ? await Promise.all(GROUPS.map(async (g) => ({ g, res: await store.list<Record<string, unknown>>(g.kind, { search: q, limit: 8, order: "updated_desc" }) }))) : [];
  const found = results.filter((r) => r.res.rows.length);
  const totalHits = found.reduce((s, r) => s + r.res.total, 0);

  return (
    <>
      <PageHeader title="Căutare" subtitle={q ? `Rezultate pentru „${q}”` : "Caută în comenzi, facturi, parteneri, vehicule, locații și CMR."} crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Căutare" }]} />
      <form method="get" action="/admin/cautare" className="mb-6 flex gap-2" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Număr comandă, client, CUI, număr auto…" className="a-input min-w-0 flex-1" aria-label="Căutare globală" autoFocus />
        <button type="submit" className="a-btn a-btn-primary">
          <Search size={15} aria-hidden /> Caută
        </button>
      </form>

      {q.length < 2 ? (
        <Panel>
          <EmptyState icon={Search} title="Scrie cel puțin 2 caractere" text="Poți căuta după număr de comandă sau factură, nume de client sau transportator, CUI, număr de înmatriculare, localitate sau notițe." />
        </Panel>
      ) : !found.length ? (
        <Panel>
          <EmptyState icon={Search} title={`Nimic găsit pentru „${q}”`} text="Încearcă un termen mai scurt sau altă grafie (diacriticele nu contează). Poți căuta și după CUI sau număr de înmatriculare." />
        </Panel>
      ) : (
        <>
          <p className="mb-4 text-[0.875rem] text-ink-3">
            {totalHits} {totalHits === 1 ? "rezultat" : "rezultate"} în {found.length} {found.length === 1 ? "categorie" : "categorii"}.
          </p>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {found.map(({ g, res }) => (
              <Panel key={g.kind} title={g.label} subtitle={res.total > res.rows.length ? `primele ${res.rows.length} din ${res.total}` : `${res.total}`} flush>
                <ul className="divide-y divide-line">
                  {res.rows.map((r) => (
                    <li key={r.id}>
                      <Link href={`${g.path}/${r.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--a-hover)]">
                        <span className="min-w-0">
                          <span className="block truncate text-[0.9375rem] font-medium text-ink">{titleOf(r)}</span>
                          <span className="block truncate text-[0.8125rem] text-ink-3">{g.sub(r as unknown as TmsRecord<never>) || "—"}</span>
                        </span>
                        {g.statusKind && r.status ? <StatusBadge kind={g.statusKind} status={r.status} /> : null}
                      </Link>
                    </li>
                  ))}
                </ul>
                {res.total > res.rows.length ? (
                  <Link href={`${g.path}?q=${encodeURIComponent(q)}`} className="block border-t border-line px-5 py-3 text-[0.8125rem] text-ink-2 hover:text-ink">
                    Vezi toate cele {res.total} →
                  </Link>
                ) : null}
              </Panel>
            ))}
          </div>
        </>
      )}
    </>
  );
}

