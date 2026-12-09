import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { PageHeader, Tabs, qs, Notice } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { findReport, runReport } from "../_lib/registry";
import { KpiStrip, ReportFilters, ReportTableView } from "../_lib/ui";

type Props = { params: Promise<{ report: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const def = findReport((await params).report);
  return { title: def ? `${def.title} · Rapoarte` : "Rapoarte" };
}

export default async function ReportPage({ params, searchParams }: Props) {
  const def = findReport((await params).report);
  if (!def) notFound();
  const sp = await searchParams;
  const { p, out } = await runReport(def, sp);
  const base = `/admin/rapoarte/${def.key}`;
  const active = out.tabs?.find((t) => t.key === p.tab)?.key ?? out.tabs?.[0]?.key;
  const hasPeriod = def.filters.includes("period");

  return (
    <>
      <PageHeader
        title={def.title}
        subtitle={hasPeriod ? `${def.subtitle} Perioadă: ${fmtDate(p.from)} – ${fmtDate(p.to)}.` : def.subtitle}
        crumbs={[{ href: "/admin", label: "Panou control" }, { href: "/admin/rapoarte", label: "Rapoarte" }, { label: def.title }]}
        actions={
          <a href={`${base}/export${qs(sp, { tab: active })}`} className="a-btn" download>
            <Download size={15} aria-hidden /> Export CSV
          </a>
        }
      />
      {out.tabs ? <Tabs active={active ?? ""} tabs={out.tabs.map((t) => ({ key: t.key, label: t.label, href: `${base}${qs(sp, { tab: t.key })}` }))} /> : null}
      <ReportFilters action={base} filters={def.filters} p={p} out={out} tab={active} />
      <KpiStrip items={out.kpis ?? []} />
      {out.tables.map((t, i) => (
        <ReportTableView key={i} t={t} />
      ))}
      {out.notes?.length ? (
        <Notice tone="blue">
          <ul className="space-y-1">
            {out.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
    </>
  );
}
