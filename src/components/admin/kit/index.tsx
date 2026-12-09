/**
 * Admin UI kit (server-safe). Every module builds its pages from these so the platform looks like one product.
 * Styling lives in app/admin/admin.css (a-* classes, theme tokens). Client pieces are in ./client.tsx.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Inbox, type LucideIcon } from "lucide-react";
import type { TmsEvent } from "@/lib/tms/types";
import { statusOf, type Tone } from "@/lib/tms/status";
import { fmtAgo, fmtDateTime, fmtMoney } from "@/lib/tms/format";
import { CountUp } from "./CountUp";

/* ───────── page frame ───────── */

export type Crumb = { href?: string; label: string };

export function PageHeader({ title, subtitle, crumbs, actions, badge }: { title: ReactNode; subtitle?: ReactNode; crumbs?: Crumb[]; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {crumbs?.length ? (
          <nav aria-label="Cale" className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-ink-3">
            {crumbs.map((c, i) => (
              <span key={i} className="inline-flex items-center gap-1.5">
                {i > 0 ? <ChevronRight size={13} aria-hidden /> : null}
                {c.href ? (
                  <Link href={c.href} className="hover:text-ink">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-ink-2">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="a-title">{title}</h1>
          {badge}
        </div>
        {subtitle ? <p className="mt-1.5 max-w-[70ch] text-[0.8438rem] text-ink-2">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({ title, subtitle, actions, children, className = "", bodyClassName = "", flush = false, id }: { title?: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; flush?: boolean; id?: string }) {
  return (
    <section id={id} className={`a-panel ${className}`}>
      {title || actions ? (
        <div className="a-panel-head">
          <div className="min-w-0">
            {title ? <h2 className="a-h2">{title}</h2> : null}
            {subtitle ? <p className="mt-0.5 text-[0.8125rem] text-ink-3">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {flush ? children : <div className={`a-panel-body ${bodyClassName}`}>{children}</div>}
    </section>
  );
}

/** KPI tile: tinted icon, big number, label, optional hint / link. */
export function Kpi({ icon: Icon, label, value, hint, tone = "blue", href }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; href?: string }) {
  const body = (
    <div className="flex items-start gap-3 p-4">
      <span className="a-icon" data-tone={tone}>
        <Icon size={17} strokeWidth={1.7} aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="a-label">{label}</p>
        <p className="a-num mt-1.5">{typeof value === "number" ? <CountUp value={value} /> : value}</p>
        {hint ? <p className="mt-1 text-[0.75rem] text-ink-3">{hint}</p> : null}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="a-tile block">
      {body}
    </Link>
  ) : (
    <div className="a-tile">{body}</div>
  );
}

export function Badge({ tone = "grey", children, plain }: { tone?: Tone; children: ReactNode; plain?: boolean }) {
  return (
    <span className="a-badge" data-tone={tone} data-plain={plain ? "" : undefined}>
      {children}
    </span>
  );
}

/** Status badge from the per-module maps in lib/tms/status.ts (kind = "order" | "invoice" | "efactura" …). */
export function StatusBadge({ kind, status }: { kind: string; status?: string | null }) {
  const s = statusOf(kind, status);
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export function Money({ value, currency, className = "" }: { value?: number | null; currency?: string; className?: string }) {
  return <span className={`tabular whitespace-nowrap ${className}`}>{fmtMoney(value, currency)}</span>;
}

/* ───────── data display ───────── */

export type Column<T> = {
  key: string;
  label: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  num?: boolean;
  /** hide below this breakpoint */
  hideBelow?: "sm" | "md" | "lg" | "xl";
};

const hideCls = { sm: "max-sm:hidden", md: "max-md:hidden", lg: "max-lg:hidden", xl: "max-xl:hidden" } as const;

export function DataTable<T>({ columns, rows, rowKey, empty, footer }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: ReactNode; footer?: ReactNode }) {
  if (!rows.length) return <div className="p-6">{empty ?? <EmptyState title="Nimic de afișat" />}</div>;
  return (
    <div className="a-table-wrap">
      <table className="a-table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`${c.num ? "num" : ""} ${c.hideBelow ? hideCls[c.hideBelow] : ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.key} className={`${c.num ? "num" : ""} ${c.hideBelow ? hideCls[c.hideBelow] : ""} ${c.className ?? ""}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </div>
  );
}

/** Label / value grid. Items with an empty value show "—". */
export function DescList({ items, className = "" }: { items: { label: ReactNode; value?: ReactNode; wide?: boolean }[]; className?: string }) {
  return (
    <dl className={`a-dl ${className}`}>
      {items.map((it, i) => (
        <div key={i} className={it.wide ? "col-span-full" : ""}>
          <dt>{it.label}</dt>
          <dd>{it.value === undefined || it.value === null || it.value === "" ? <span className="text-ink-3">—</span> : it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ title, text, action, icon: Icon = Inbox }: { title: string; text?: ReactNode; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="a-icon" data-tone="grey">
        <Icon size={19} strokeWidth={1.6} aria-hidden />
      </span>
      <p className="mt-4 text-[0.9375rem] font-medium text-ink">{title}</p>
      {text ? <p className="mt-1.5 max-w-[46ch] text-[0.875rem] text-ink-3">{text}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = "blue", title, children }: { tone?: Tone; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border px-4 py-3 text-[0.875rem]" style={{ background: `var(--tone-${tone}-bg)`, borderColor: `color-mix(in srgb, var(--tone-${tone}-solid) 30%, transparent)`, color: `var(--tone-${tone}-fg)` }}>
      {title ? <p className="font-medium">{title}</p> : null}
      {children ? <div className={title ? "mt-1 opacity-90" : ""}>{children}</div> : null}
    </div>
  );
}

/* ───────── navigation pieces ───────── */

/** Link tabs: active one decided by the caller (usually from ?tab=). */
export function Tabs({ tabs, active }: { tabs: { key: string; label: ReactNode; href: string; count?: number }[]; active: string }) {
  return (
    <nav className="a-tabs mb-5" aria-label="Secțiuni">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className="a-tab" aria-current={t.key === active ? "page" : undefined} scroll={false}>
          {t.label}
          {typeof t.count === "number" ? <span className="rounded-full bg-[var(--tone-grey-bg)] px-1.5 font-mono text-[0.6875rem] text-ink-3">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Builds "?a=1&b=2" from the current params with overrides (undefined/"" removes a key). */
export function qs(base: Record<string, string | string[] | undefined>, over: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(base)) if (typeof v === "string" && v) p.set(k, v);
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined || v === "") p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export function Pagination({ total, page, perPage, hrefFor }: { total: number; page: number; perPage: number; hrefFor: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages <= 1) return <p className="px-5 py-3 text-[0.8125rem] text-ink-3">{total} {total === 1 ? "înregistrare" : "înregistrări"}</p>;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[0.8125rem] text-ink-3">
      <span>
        {(page - 1) * perPage + 1}–{Math.min(total, page * perPage)} din {total}
      </span>
      <div className="flex items-center gap-1">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className="a-btn a-btn-sm a-btn-icon" aria-label="Pagina anterioară">
            <ChevronLeft size={15} />
          </Link>
        ) : null}
        <span className="px-2">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link href={hrefFor(page + 1)} className="a-btn a-btn-sm a-btn-icon" aria-label="Pagina următoare">
            <ChevronRight size={15} />
          </Link>
        ) : null}
      </div>
    </div>
  );
}

/**
 * GET filter bar for list pages: search box + any selects passed as children (name = query param).
 * Submits on Enter / "Filtrează"; "Resetează" goes back to the bare path.
 */
export function FilterBar({ action, q, placeholder = "Caută…", children, resetHref }: { action: string; q?: string; placeholder?: string; children?: ReactNode; resetHref?: string }) {
  return (
    <form method="get" action={action} className="flex flex-wrap items-end gap-2 border-b border-line p-4">
      <input type="search" name="q" defaultValue={q} placeholder={placeholder} className="a-input a-input-sm min-w-[200px] flex-1 sm:max-w-[320px]" aria-label="Căutare" />
      {children}
      <button type="submit" className="a-btn a-btn-sm">
        Filtrează
      </button>
      <Link href={resetHref ?? action} className="a-btn a-btn-sm a-btn-ghost">
        Resetează
      </Link>
    </form>
  );
}

export function FilterSelect({ name, value, options, label }: { name: string; value?: string; options: [string, string][] | Record<string, string>; label: string }) {
  const entries = Array.isArray(options) ? options : Object.entries(options);
  return (
    <select name={name} defaultValue={value ?? ""} className="a-select a-input-sm w-auto min-w-[150px]" aria-label={label}>
      <option value="">{label}: toate</option>
      {entries.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}

/* ───────── forms (server-renderable pieces; interactivity in ./client) ───────── */

export function Field({ label, name, hint, error, required, children, className = "" }: { label: ReactNode; name?: string; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label className="a-field-label" htmlFor={name}>
        {label}
        {required ? <span className="text-[var(--tone-red-fg)]"> *</span> : null}
      </label>
      {children}
      {error ? <p className="a-field-error">{error}</p> : hint ? <p className="a-field-hint">{hint}</p> : null}
    </div>
  );
}

/** Titled block inside a form; children laid out on a responsive 12-col grid (use col-span-* on fields). */
export function FormSection({ title, subtitle, children, actions }: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="a-panel">
      <div className="a-panel-head">
        <div>
          <h2 className="a-h2">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-[0.8125rem] text-ink-3">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      <div className="grid grid-cols-12 gap-x-3 gap-y-3 p-4">{children}</div>
    </section>
  );
}

export function SelectOptions({ options, placeholder }: { options: readonly string[] | [string, string][] | Record<string, string>; placeholder?: string }) {
  const entries: [string, string][] = Array.isArray(options) ? (options as (string | [string, string])[]).map((o) => (Array.isArray(o) ? o : [o, o])) : Object.entries(options);
  return (
    <>
      {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
      {entries.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </>
  );
}

/* ───────── history ───────── */

const ACTION_LABEL: Record<string, string> = {
  created: "a creat",
  updated: "a modificat",
  status: "a schimbat statusul",
  note: "a adăugat o notă",
  file: "a încărcat un document",
  document: "a generat un document",
  deleted: "a arhivat",
  restored: "a restaurat",
  payment: "a înregistrat o plată",
};

/** Istoric (log-uri) for a record. `fieldLabels` translates data keys in the change list. */
export function EventLog({ events, fieldLabels = {} }: { events: TmsEvent[]; fieldLabels?: Record<string, string> }) {
  if (!events.length) return <p className="text-[0.875rem] text-ink-3">Nicio modificare înregistrată.</p>;
  const label = (k: string) => fieldLabels[k] ?? (k === "__status" ? "Status" : k === "__number" ? "Număr" : k === "__title" ? "Denumire" : k);
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative">
          <span aria-hidden className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--a-panel-solid)] bg-[var(--a-brand-strong)]" />
          <p className="text-[0.875rem] text-ink">
            <span className="font-medium">{e.author ?? "Sistem"}</span> {ACTION_LABEL[e.action] ?? e.action}
            {e.message ? <span className="text-ink-2"> — {e.message}</span> : null}
          </p>
          {e.changes && Object.keys(e.changes).length ? (
            <p className="mt-0.5 text-[0.8125rem] text-ink-3">
              {Object.keys(e.changes)
                .slice(0, 8)
                .map(label)
                .join(", ")}
              {Object.keys(e.changes).length > 8 ? "…" : ""}
            </p>
          ) : null}
          <p className="mt-0.5 text-[0.75rem] text-ink-3" title={fmtDateTime(e.at)}>
            {fmtAgo(e.at)}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Small stat row used inside panels: label left, value right. */
export function StatRow({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[0.875rem]">
      <span className="text-ink-2">{label}</span>
      <span className={`tabular text-right ${strong ? "font-semibold text-ink" : "text-ink"}`}>{value}</span>
    </div>
  );
}

/** Horizontal bars (simple chart). */
export function BarList({ rows, format = (n) => String(n) }: { rows: { label: ReactNode; value: number; href?: string; tone?: Tone }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-[0.875rem] text-ink-3">Nu există date încă.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-[0.875rem]">
              <span className="min-w-0 truncate text-ink-2">{r.label}</span>
              <span className="tabular text-ink">{format(r.value)}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--tone-grey-bg)]">
              <div className="a-bar-x h-full rounded-full" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: `var(--tone-${r.tone ?? "blue"}-solid)`, animationDelay: `${i * 60}ms` }} />
            </div>
          </>
        );
        return <li key={i}>{r.href ? <Link href={r.href} className="block hover:opacity-90">{inner}</Link> : inner}</li>;
      })}
    </ul>
  );
}
