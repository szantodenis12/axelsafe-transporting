import type { Metadata } from "next";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, qs, type Column } from "@/components/admin/kit";
import { ActionForm, AutoSubmitSelect } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { CARGO_TYPES, QUOTE_STATUS, TRANSPORT_TYPES, type QuoteData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { setQuoteStatus } from "./actions";

export const metadata: Metadata = { title: "Cotații" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;

export default async function QuotesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const type = one(sp.type);
  const cargoType = one(sp.cargo);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const { rows: found } = await store.list<QuoteData>("quote", { search: q || undefined, status: status || undefined, where: type ? { transportType: type } : undefined, limit: 10_000, order: "created_desc" });
  const all = found.filter((r) => !cargoType || r.data.cargo.some((c) => c.type === cargoType));
  const rows = all.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const columns: Column<TmsRecord<QuoteData>>[] = [
    { key: "nr", label: "Nr.", render: (r) => <Link href={`/admin/cotatii/${r.id}`} className="row-link whitespace-nowrap">{r.number}</Link> },
    { key: "date", label: "Dată", render: (r) => <span className="whitespace-nowrap">{fmtDate(r.data.date)}</span> },
    { key: "client", label: "Client / prospect", render: (r) => (r.data.clientId ? <Link href={`/admin/clienti/${r.data.clientId}`} className="row-link">{r.data.clientName}</Link> : <span>{r.data.clientName ?? "—"} <span className="muted">(prospect)</span></span>) },
    { key: "type", label: "Tip transport", hideBelow: "xl", render: (r) => <span className="muted whitespace-nowrap">{TRANSPORT_TYPES[r.data.transportType]}</span> },
    {
      key: "status",
      label: "Status",
      render: (r) => (
        <ActionForm action={setQuoteStatus}>
          <input type="hidden" name="id" value={r.id} />
          <AutoSubmitSelect name="status" defaultValue={r.status} aria-label={`Status ${r.number}`} className="a-select a-input-sm w-auto min-w-[140px]">
            {Object.entries(QUOTE_STATUS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </AutoSubmitSelect>
        </ActionForm>
      ),
    },
    { key: "route", label: "Rută A → B", render: (r) => <span className="whitespace-nowrap">{r.data.route?.from ?? "—"} → {r.data.route?.to ?? "—"}</span> },
    { key: "load", label: "Încărcare", hideBelow: "md", render: (r) => <span className="muted whitespace-nowrap">{fmtDate(r.data.stops.find((s) => s.kind === "load")?.date)}</span> },
    { key: "cargo", label: "Marfă", hideBelow: "lg", render: (r) => <span className="muted">{r.data.cargo[0]?.type ?? "—"}{r.data.cargo[0]?.weightKg ? ` · ${r.data.cargo[0].weightKg} kg` : ""}</span> },
    { key: "budget", label: "Buget", num: true, hideBelow: "md", render: (r) => <span className="whitespace-nowrap">{fmtMoney(r.data.budget, r.data.currency)}</span> },
    { key: "offer", label: "Ofertă", num: true, render: (r) => <span className="whitespace-nowrap">{fmtMoney(r.data.offeredPrice, r.data.currency)}</span> },
    { key: "fw", label: "Forwarder", hideBelow: "xl", render: (r) => <span className="muted">{r.data.forwarderName ?? "—"}</span> },
    { key: "order", label: "Comandă", hideBelow: "lg", render: (r) => (r.data.orderId ? <Link href={`/admin/comenzi/${r.data.orderId}`} className="row-link">Vezi</Link> : "—") },
  ];

  return (
    <>
      <PageHeader
        title="Cotații"
        subtitle="Cereri și oferte de transport, înainte de comandă."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Gestiune" }, { label: "Cotații" }]}
        actions={
          <Link href="/admin/cotatii/noua" className="a-btn a-btn-primary">
            <Plus size={15} /> Adaugă cotație
          </Link>
        }
      />
      <Panel flush>
        <FilterBar action="/admin/cotatii" q={q} placeholder="Caută după client, rută, număr…">
          <FilterSelect name="status" value={status} label="Status" options={QUOTE_STATUS} />
          <FilterSelect name="type" value={type} label="Tip transport" options={TRANSPORT_TYPES} />
          <FilterSelect name="cargo" value={cargoType} label="Tip marfă" options={[...CARGO_TYPES].map((c) => [c, c] as [string, string])} />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              icon={FileText}
              title={q || status || type || cargoType ? "Nicio cotație găsită" : "Nicio cotație încă"}
              text="Notează cererile de transport primite și transformă-le în comenzi."
              action={
                <Link href="/admin/cotatii/noua" className="a-btn a-btn-primary">
                  <Plus size={15} /> Adaugă cotație
                </Link>
              }
            />
          }
        />
        <Pagination total={all.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/cotatii${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
