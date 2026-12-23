import type { Metadata } from "next";
import Link from "next/link";
import { BellRing, CheckCircle2, Clock, Download, ShieldAlert } from "lucide-react";
import { Badge, EmptyState, Kpi, PageHeader, Panel, Tabs } from "@/components/admin/kit";
import { fmtDate } from "@/lib/tms/format";
import { ALERT_TABS, computeAlerts, type AlertTab } from "@/lib/tms/alerts";
import { SYNC_THROTTLE_MS, syncAlertTasks } from "@/lib/tms/alert-tasks";
import { tms } from "@/lib/tms/store";

export const metadata: Metadata = { title: "Centru de alerte" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const TAB_KEYS = Object.keys(ALERT_TABS) as AlertTab[];

const rel = (days: number) => (days === 0 ? "azi" : days > 0 ? `în ${days} ${days === 1 ? "zi" : "zile"}` : `acum ${-days} ${days === -1 ? "zi" : "zile"}`);

export default async function AlertsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store, actor } = await tms();
  const alerts = await computeAlerts(store);
  await syncAlertTasks(store, actor, { alerts, throttleMs: SYNC_THROTTLE_MS });
  const requested = one(sp.tab);
  const tab: AlertTab | "all" = (TAB_KEYS as string[]).includes(requested) ? (requested as AlertTab) : "all";
  const counts = Object.fromEntries(TAB_KEYS.map((k) => [k, alerts.filter((a) => a.tab === k).length])) as Record<AlertTab, number>;
  const shown = tab === "all" ? alerts : alerts.filter((a) => a.tab === tab);
  const overdue = alerts.filter((a) => a.level === "overdue").length;
  const soon = alerts.length - overdue;
  const affected = TAB_KEYS.filter((k) => counts[k] > 0).length;

  return (
    <>
      <PageHeader
        title="Centru de alerte"
        subtitle="Facturi scadente, documente care expiră și curse cu probleme, într-un singur loc."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Alerte" }]}
        actions={
          <a href={`/admin/alerte/export${tab === "all" ? "" : `?tab=${tab}`}`} className="a-btn" download>
            <Download size={15} /> Export CSV
          </a>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={BellRing} label="Total alerte" value={alerts.length} tone="blue" hint="Active în acest moment" />
        <Kpi icon={ShieldAlert} label="Depășite" value={overdue} tone={overdue ? "red" : "green"} hint="Termen trecut" />
        <Kpi icon={Clock} label="În curând" value={soon} tone={soon ? "amber" : "green"} hint="În fereastra de avertizare" />
        <Kpi icon={CheckCircle2} label="Categorii afectate" value={`${affected} / ${TAB_KEYS.length}`} tone="teal" />
      </div>
      <Tabs
        active={tab}
        tabs={[
          { key: "all", label: "Toate", href: "/admin/alerte", count: alerts.length },
          ...TAB_KEYS.map((k) => ({ key: k, label: ALERT_TABS[k], href: `/admin/alerte?tab=${k}`, count: counts[k] })),
        ]}
      />
      <Panel flush>
        {shown.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="Nicio alertă" text="Totul este la zi pentru această categorie." />
        ) : (
          <ul className="divide-y divide-[var(--color-line)]">
            {shown.map((a, i) => (
              <li key={`${a.href}-${a.title}-${i}`}>
                <Link href={a.href} className="flex flex-col gap-2 px-5 py-3.5 hover:bg-[var(--a-hover)] sm:flex-row sm:items-center sm:gap-4">
                  <span className="sm:w-28 sm:shrink-0">
                    <Badge tone={a.level === "overdue" ? "red" : "amber"}>{a.badge ?? (a.level === "overdue" ? "Depășit" : "În curând")}</Badge>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.9375rem] font-medium text-ink">{a.title}</span>
                    {a.detail ? <span className="block truncate text-[0.8125rem] text-ink-3">{a.detail}</span> : null}
                  </span>
                  {tab === "all" ? <span className="text-[0.8125rem] text-ink-3 sm:w-36 sm:shrink-0">{ALERT_TABS[a.tab]}</span> : null}
                  <span className="text-[0.8125rem] sm:w-40 sm:shrink-0 sm:text-right">
                    <span className="tabular text-ink">{fmtDate(a.date)}</span>
                    <span className={`block ${a.level === "overdue" ? "text-[var(--tone-red-fg)]" : "text-ink-3"}`}>{rel(a.days)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
