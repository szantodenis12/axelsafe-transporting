import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable, EmptyState, Panel, SelectOptions, type Column } from "@/components/admin/kit";
import { TRANSPORT_TYPES } from "@/lib/tms/kinds";
import { fmtDate, fmtInt, fmtNum } from "@/lib/tms/format";
import type { Cell, Col, Params, ReportKpi, ReportOut, ReportTable } from "./core";
import type { FilterKey } from "./registry";

const MAX_ROWS = 300;

export function KpiStrip({ items }: { items: ReportKpi[] }) {
  if (!items.length) return null;
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {items.map((k, i) => (
        <div key={i} className="a-tile p-4">
          <p className="a-label flex items-center gap-2">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: `var(--tone-${k.tone ?? "blue"}-solid)` }} />
            <span className="truncate">{k.label}</span>
          </p>
          <p className="tabular mt-2 text-[1.375rem] font-light leading-tight tracking-[-0.02em] text-ink">{k.value}</p>
          {k.hint ? <p className="mt-1 text-[0.8125rem] text-ink-3">{k.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}

const NUM = new Set(["int", "money", "pct"]);

function cellNode(c: Cell, col: Col): ReactNode {
  if (c === null || c === "") return <span className="text-ink-3">—</span>;
  if (typeof c === "object") {
    const t = c.href ? (
      <Link href={c.href} className="row-link">
        {c.text}
      </Link>
    ) : (
      c.text
    );
    return c.tone ? <span className="a-badge" data-tone={c.tone}>{t}</span> : t;
  }
  let text: string;
  if (typeof c === "number") text = col.kind === "int" ? fmtInt(c) : col.kind === "pct" ? `${fmtNum(c, 1)}%` : col.kind === "money" ? fmtNum(c) : String(c);
  else text = col.kind === "date" ? fmtDate(c) : c;
  if (col.signed && typeof c === "number" && c < 0) return <span style={{ color: "var(--tone-red-fg)" }}>{text}</span>;
  return text;
}

export function ReportTableView({ t }: { t: ReportTable }) {
  const shown = t.rows.slice(0, MAX_ROWS);
  const columns: Column<{ i: number; cells: Cell[] }>[] = t.cols.map((col, ci) => ({
    key: String(ci),
    label: col.label,
    num: NUM.has(col.kind ?? ""),
    hideBelow: col.hideBelow,
    render: (r) => cellNode(r.cells[ci] ?? null, col),
  }));
  const foot = t.foot && t.rows.length ? (
    <tr className="font-semibold">
      {t.cols.map((col, ci) => (
        <td key={ci} className={`${NUM.has(col.kind ?? "") ? "num" : ""} ${col.hideBelow === "sm" ? "max-sm:hidden" : col.hideBelow === "md" ? "max-md:hidden" : col.hideBelow === "lg" ? "max-lg:hidden" : ""}`}>
          {t.foot?.[ci] === "" || t.foot?.[ci] == null ? "" : cellNode(t.foot[ci], col)}
        </td>
      ))}
    </tr>
  ) : undefined;
  return (
    <Panel title={t.title} subtitle={t.subtitle} flush className="mb-6">
      <DataTable columns={columns} rows={shown.map((cells, i) => ({ i, cells }))} rowKey={(r) => String(r.i)} footer={foot} empty={<EmptyState title={t.empty ?? "Nimic de afișat"} />} />
      {t.rows.length > MAX_ROWS ? <p className="border-t border-line px-5 py-3 text-[0.8125rem] text-ink-3">Se afișează primele {MAX_ROWS} din {fmtInt(t.rows.length)} rânduri. Exportul CSV conține lista completă.</p> : null}
    </Panel>
  );
}

/** GET filter form for a report; only the filters the report declares are rendered. */
export function ReportFilters({ action, filters, p, out, tab }: { action: string; filters: FilterKey[]; p: Params; out: ReportOut; tab?: string }) {
  if (!filters.length) return null;
  const has = (k: FilterKey) => filters.includes(k);
  const opt = (v?: [string, string][]) => v ?? [];
  return (
    <form method="get" action={action} className="a-panel mb-6 flex flex-wrap items-end gap-3 p-4">
      {tab ? <input type="hidden" name="tab" value={tab} /> : null}
      {has("period") ? (
        <>
          <F label="De la">
            <input type="date" name="from" defaultValue={p.from} className="a-input a-input-sm" />
          </F>
          <F label="Până la">
            <input type="date" name="to" defaultValue={p.to} className="a-input a-input-sm" />
          </F>
        </>
      ) : null}
      {has("client") ? (
        <F label="Client">
          <select name="client" defaultValue={p.client} className="a-select a-input-sm min-w-[160px]">
            <SelectOptions options={opt(out.options?.clients)} placeholder="Toți clienții" />
          </select>
        </F>
      ) : null}
      {has("carrier") ? (
        <F label="Transportator">
          <select name="carrier" defaultValue={p.carrier} className="a-select a-input-sm min-w-[160px]">
            <SelectOptions options={opt(out.options?.carriers)} placeholder="Toți transportatorii" />
          </select>
        </F>
      ) : null}
      {has("user") ? (
        <F label="Utilizator">
          <select name="user" defaultValue={p.user} className="a-select a-input-sm min-w-[160px]">
            <SelectOptions options={opt(out.options?.users)} placeholder="Toți utilizatorii" />
          </select>
        </F>
      ) : null}
      {has("tt") ? (
        <F label="Tip transport">
          <select name="tt" defaultValue={p.tt} className="a-select a-input-sm min-w-[160px]">
            <SelectOptions options={TRANSPORT_TYPES} placeholder="Toate tipurile" />
          </select>
        </F>
      ) : null}
      {has("dt") ? (
        <F label="Tip dată">
          <select name="dt" defaultValue={p.dt} className="a-select a-input-sm">
            <SelectOptions options={{ order: "Dată comandă", loading: "Dată încărcare", unloading: "Dată descărcare" }} />
          </select>
        </F>
      ) : null}
      {has("vat") ? (
        <F label="TVA">
          <select name="vat" defaultValue={p.vat} className="a-select a-input-sm">
            <SelectOptions options={{ net: "Fără TVA (net)", gross: "TVA inclus (brut)" }} />
          </select>
        </F>
      ) : null}
      {has("cur") ? (
        <F label="Monedă raport">
          <select name="cur" defaultValue={p.cur} className="a-select a-input-sm">
            <SelectOptions options={["EUR", "RON", "USD", "GBP"]} />
          </select>
        </F>
      ) : null}
      <button type="submit" className="a-btn a-btn-primary a-btn-sm">
        Caută
      </button>
      <Link href={action} className="a-btn a-btn-sm a-btn-ghost">
        Resetează
      </Link>
    </form>
  );
}

function F({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="a-field-label !mb-0">{label}</span>
      {children}
    </label>
  );
}
