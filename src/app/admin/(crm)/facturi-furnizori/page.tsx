import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Receipt, Wallet } from "lucide-react";
import { Badge, DataTable, EmptyState, FilterBar, FilterSelect, Kpi, PageHeader, Pagination, Panel, StatusBadge, qs, type Column } from "@/components/admin/kit";
import { fmtByCurrency, fmtDate, fmtMoney, sumByCurrency } from "@/lib/tms/format";
import { round2, today, type VendorData, type VendorInvoiceData } from "@/lib/tms/kinds";
import { getNomenclatures } from "@/lib/tms/settings";
import { isLocked } from "@/lib/tms/lock";
import { LockIcon } from "@/components/admin/LockNotice";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";

export const metadata: Metadata = { title: "Facturi furnizori" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const PER_PAGE = 50;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default async function VendorInvoicesPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = one(sp.status);
  const vendor = one(sp.vendor);
  const category = one(sp.category);
  const from = one(sp.from);
  const to = one(sp.to);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const { store } = await tms();
  const [all, vendors, nom] = await Promise.all([store.all<VendorInvoiceData>("vendor_invoice"), store.all<VendorData>("vendor"), getNomenclatures(store)]);
  const t = today();
  const needle = norm(q);
  const rows = all
    .filter((r) => (!status || r.status === status) && (!vendor || r.data.partnerId === vendor) && (!category || r.data.category === category) && (!from || r.data.issueDate >= from) && (!to || r.data.issueDate <= to))
    .filter((r) => !needle || norm(`${r.data.invoiceNumber} ${r.data.partnerName ?? ""} ${r.data.description ?? ""} ${r.data.category}`).includes(needle))
    .sort((a, b) => b.data.issueDate.localeCompare(a.data.issueDate));
  const open = rows.filter((r) => r.status !== "paid");
  const toPay = sumByCurrency(open.map((r) => ({ amount: round2(r.data.totals.total - r.data.paid), currency: r.data.currency })));
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const columns: Column<TmsRecord<VendorInvoiceData>>[] = [
    { key: "vendor", label: "Furnizor", render: (r) => <Link href={`/admin/facturi-furnizori/${r.id}`} className="row-link">{r.data.partnerName ?? "—"}</Link> },
    { key: "number", label: "Număr", render: (r) => <span className="tabular">{r.data.invoiceNumber}{isLocked("vendor_invoice", r) ? <> <LockIcon /></> : null}</span> },
    { key: "cat", label: "Categorie", hideBelow: "md", render: (r) => <span className="muted">{r.data.category}{r.data.expenseType === "direct" ? " · directă" : ""}</span> },
    { key: "doc", label: "Document", hideBelow: "lg", render: (r) => (r.data.file ? <a className="underline" href={`/admin/fisiere?path=${encodeURIComponent(r.data.file.path)}`} target="_blank" rel="noreferrer">Vizualizare</a> : <span className="muted">—</span>) },
    { key: "issue", label: "Emitere", hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.data.issueDate)}</span> },
    {
      key: "due",
      label: "Scadență",
      render: (r) => {
        const l = r.status !== "paid" && r.data.dueDate < t;
        return (
          <span className="tabular whitespace-nowrap" style={l ? { color: "var(--tone-red-fg)", fontWeight: 600 } : undefined}>
            {fmtDate(r.data.dueDate)}
            {l ? <span className="ml-1.5 align-middle"><Badge tone="red">Restantă</Badge></span> : null}
          </span>
        );
      },
    },
    { key: "status", label: "Status", render: (r) => <StatusBadge kind="vendor_invoice" status={r.status} /> },
    { key: "total", label: "Total", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.data.totals.total)}</span> },
    { key: "cur", label: "Monedă", hideBelow: "sm", render: (r) => r.data.currency },
  ];
  const add = <Link href="/admin/facturi-furnizori/noua" className="a-btn a-btn-primary"><Plus size={15} /> Adaugă factură furnizor</Link>;
  return (
    <>
      <PageHeader title="Facturi furnizori" subtitle="Facturile de cheltuieli: combustibil, service, asigurări, abonamente." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "Facturi furnizori" }]} actions={add} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <Kpi icon={Wallet} label="De plătit" tone="blue" value={<span className="text-[1.25rem]">{fmtByCurrency(toPay)}</span>} hint={`${open.length} facturi neachitate`} />
      </div>
      <Panel flush>
        <FilterBar action="/admin/facturi-furnizori" q={q} placeholder="Caută după furnizor, număr, descriere…">
          <FilterSelect name="status" value={status} label="Status" options={{ unpaid: "Neplătită", partial: "Parțial", paid: "Plătită" }} />
          <FilterSelect name="vendor" value={vendor} label="Furnizor" options={vendors.map((v) => [v.id, v.data.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], "ro"))} />
          <FilterSelect name="category" value={category} label="Categorie" options={nom.expenseCategories.map((c) => [c, c] as [string, string])} />
          <input type="date" name="from" defaultValue={from} className="a-input a-input-sm w-auto" aria-label="Emise de la" />
          <input type="date" name="to" defaultValue={to} className="a-input a-input-sm w-auto" aria-label="Emise până la" />
        </FilterBar>
        <DataTable columns={columns} rows={pageRows} rowKey={(r) => r.id} empty={<EmptyState icon={Receipt} title={q || status || vendor || category ? "Nicio factură găsită" : "Nicio factură de la furnizori"} text="Adaugă facturile de cheltuieli ca să vezi ce ai de plătit și cât cheltui pe categorii." action={add} />} />
        <Pagination total={rows.length} page={page} perPage={PER_PAGE} hrefFor={(p) => `/admin/facturi-furnizori${qs(sp, { page: p > 1 ? p : undefined })}`} />
      </Panel>
    </>
  );
}
