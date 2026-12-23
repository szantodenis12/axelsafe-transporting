import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Check, Plus, Wallet } from "lucide-react";
import { DataTable, EmptyState, FilterBar, FilterSelect, PageHeader, Pagination, Panel, StatRow, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import type { ExpenseData } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { tms } from "@/lib/tms/store";
import { toggleExpensePaid } from "./actions";
import { CostPerKmPanel, defaultCostPeriod } from "./CostPerKmPanel";
import { expenseOptions } from "./options";

export const metadata: Metadata = { title: "Cheltuieli" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const fold = (s: string) => s.normalize("NFD").replace(new RegExp(String.fromCharCode(91, 768, 45, 879, 93), "g"), "").toLowerCase();

export default async function ExpensesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const category = one(sp.category);
  const vehicle = one(sp.vehicle);
  const paid = one(sp.paid);
  const from = one(sp.from);
  const to = one(sp.to);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const period = defaultCostPeriod(one(sp.kmFrom), one(sp.kmTo));
  const keep = Object.fromEntries((["q", "category", "vehicle", "paid", "from", "to"] as const).flatMap((k) => (one(sp[k]) ? [[k, one(sp[k])]] : [])));
  const { store } = await tms();
  const [all, opts] = await Promise.all([store.all<ExpenseData>("expense"), expenseOptions(store)]);
  const needle = fold(q);
  const filtered = all
    .filter((e) => {
      const d = e.data;
      if (category && d.category !== category) return false;
      if (vehicle && d.vehicleId !== vehicle) return false;
      if (paid === "1" && !d.paid) return false;
      if (paid === "0" && d.paid) return false;
      if (from && d.date < from) return false;
      if (to && d.date > to) return false;
      if (needle && !fold(`${d.category} ${d.vendorName ?? ""} ${d.description ?? ""}`).includes(needle)) return false;
      return true;
    })
    .sort((a, b) => b.data.date.localeCompare(a.data.date));
  const pageRows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const items = filtered.map((e) => ({ amount: e.data.amount, currency: e.data.currency }));
  const totals = sumByCurrency(items);
  const unpaidTotals = sumByCurrency(filtered.filter((e) => !e.data.paid).map((e) => ({ amount: e.data.amount, currency: e.data.currency })));
  const byCat = new Map<string, { amount: number; currency: string }[]>();
  for (const e of filtered) byCat.set(e.data.category, [...(byCat.get(e.data.category) ?? []), { amount: e.data.amount, currency: e.data.currency }]);
  const catRows = [...byCat.entries()].map(([c, xs]) => ({ category: c, totals: sumByCurrency(xs), count: xs.length })).sort((a, b) => b.count - a.count);
  const vehicleName = new Map(opts.vehicles.map((v) => [v.id, v.name.split(" · ")[0]]));

  const columns: Column<TmsRecord<ExpenseData>>[] = [
    { key: "date", label: "Data", render: (e) => <span className="tabular">{fmtDate(e.data.date)}</span> },
    {
      key: "cat",
      label: "Categorie",
      render: (e) => (
        <Link href={`/admin/cheltuieli/${e.id}`} className="row-link">
          {e.data.category}
        </Link>
      ),
    },
    { key: "vendor", label: "Furnizor", hideBelow: "md", render: (e) => <span className="muted">{e.data.vendorName ?? "—"}</span> },
    { key: "type", label: "Tip", hideBelow: "lg", render: (e) => <span className="muted">{e.data.expenseType === "direct" ? "Directă" : "Indirectă"}</span> },
    { key: "vehicle", label: "Vehicul", hideBelow: "lg", render: (e) => (e.data.vehicleId ? <Link href={`/admin/flota/${e.data.vehicleId}`} className="row-link">{vehicleName.get(e.data.vehicleId) ?? "Vehicul"}</Link> : <span className="muted">—</span>) },
    { key: "amount", label: "Sumă", num: true, render: (e) => <span className="tabular whitespace-nowrap">{fmtMoney(e.data.amount, e.data.currency)}</span> },
    { key: "vat", label: "TVA", num: true, hideBelow: "xl", render: (e) => (e.data.vatRate != null ? `${e.data.vatRate}%` : "—") },
    { key: "status", label: "Plată", render: (e) => <StatusBadge kind="expense" status={e.status ?? (e.data.paid ? "paid" : "unpaid")} /> },
    {
      key: "act",
      label: "",
      render: (e) =>
        e.data.paid ? null : (
          <span className="flex justify-end">
            <ActionButton action={toggleExpensePaid} fields={{ id: e.id }} className="a-btn a-btn-sm a-btn-ghost" title="Marchează plătită">
              <Check size={14} /> <span className="max-sm:sr-only">Plătită</span>
            </ActionButton>
          </span>
        ),
    },
  ];

  const add = (
    <Link href="/admin/cheltuieli/noua" className="a-btn a-btn-primary">
      <Plus size={15} /> Adaugă cheltuială
    </Link>
  );
  return (
    <>
      <PageHeader
        title="Cheltuieli"
        subtitle="Cheltuielile firmei, directe (vehicul, cursă) și indirecte, cu totaluri pe monedă și categorie."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Cheltuieli" }]}
        actions={add}
      />
      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Totaluri pe categorii" subtitle={`${filtered.length} cheltuieli în filtrul curent`} bodyClassName="!pt-2">
          {catRows.length ? (
            <div className="max-h-64 overflow-auto">
              {catRows.map((c) => (
                <StatRow key={c.category} label={`${c.category} (${c.count})`} value={fmtByCurrency(c.totals)} />
              ))}
            </div>
          ) : (
            <p className="text-[0.875rem] text-ink-3">Nicio cheltuială în filtrul curent.</p>
          )}
        </Panel>
        <Panel title="Totaluri pe monedă" bodyClassName="!pt-2">
          {Object.keys(totals).length ? (
            <>
              {Object.entries(totals).map(([cur, v]) => (
                <StatRow key={cur} label={cur} value={fmtMoney(v, cur)} strong />
              ))}
              <div className="mt-2 border-t border-line pt-2">
                <StatRow label="Din care neplătite" value={fmtByCurrency(unpaidTotals)} />
              </div>
            </>
          ) : (
            <p className="text-[0.875rem] text-ink-3">—</p>
          )}
        </Panel>
      </div>
      <div className="mb-6">
        <Suspense fallback={<Panel title="Cost pe km pe camion"><p className="text-[0.875rem] text-ink-3">Se calculează…</p></Panel>}>
          <CostPerKmPanel store={store} from={period.from} to={period.to} filters={{ action: "/admin/cheltuieli", fromName: "kmFrom", toName: "kmTo", hidden: keep }} />
        </Suspense>
      </div>
      <Panel flush>
        <FilterBar action="/admin/cheltuieli" q={q} placeholder="Caută după furnizor, descriere…">
          <FilterSelect name="category" value={category} label="Categorie" options={opts.categories.map((c) => [c, c] as [string, string])} />
          <FilterSelect name="vehicle" value={vehicle} label="Vehicul" options={opts.vehicles.map((v) => [v.id, v.name] as [string, string])} />
          <FilterSelect name="paid" value={paid} label="Plată" options={[["1", "Plătite"], ["0", "Neplătite"]]} />
          <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" aria-label="De la data" />
          <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Până la data" />
        </FilterBar>
        <DataTable
          columns={columns}
          rows={pageRows}
          rowKey={(e) => e.id}
          empty={<EmptyState icon={Wallet} title={q || category || vehicle || paid || from || to ? "Nicio cheltuială găsită" : "Nicio cheltuială înregistrată"} text="Adaugă combustibil, service, taxe de drum, asigurări sau alte costuri." action={add} />}
        />
        <Pagination total={filtered.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/cheltuieli${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
