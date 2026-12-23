/**
 * Tasks created automatically from important alerts. SERVER ONLY.
 *
 * Dedupe: every alert has a stable `key` (alerts.ts). A task carries `data.alertKey` + `data.source = "alert"`.
 *  - an open (not done, not archived) task with the same key → nothing is created;
 *  - only done / archived tasks → a new one is created only when the alert is still active and the last one was closed ≥ 7 days ago.
 * The read-only demo store never writes: `virtualAlertTasks` returns the would-be tasks so the UI can still show them.
 */
import { ALERT_TABS, computeAlerts, type Alert } from "./alerts";
import type { TaskData } from "./kinds";
import { getSetting, saveSetting } from "./settings";
import type { Actor, TmsRecord, TmsStore } from "./types";

if (typeof window !== "undefined") {
  throw new Error("lib/tms/alert-tasks must never be bundled for the browser");
}

export const REOPEN_AFTER_DAYS = 7;
export const SYNC_THROTTLE_MS = 10 * 60_000;
export const ALERT_TASK_ACTOR: Actor = { id: null, name: "Alerte (automat)" };

const DAY = 86_400_000;
const TAB_PREFIX: Record<Alert["tab"], string> = {
  invoices: "Factură scadentă",
  carrierInvoices: "De plătit transportator",
  trips: "Cursă",
  fleet: "Flotă",
  drivers: "Angajat",
  carriers: "Transportator",
  clients: "Client",
};

export const isDemoStore = (store: TmsStore) => "demo" in store;

export const getAlertTasksEnabled = async (store: TmsStore) => (await getSetting<{ enabled: boolean }>(store, "alert_tasks", { enabled: true })).enabled !== false;

/** Which alerts are important enough for a task: everything overdue, trips at risk / stopped, invoices due today. */
export function isImportant(a: Alert): boolean {
  if (a.level === "overdue") return true;
  if (a.tab === "trips") return a.badge === "Risc" || a.badge === "Oprit";
  if (a.tab === "invoices" || a.tab === "carrierInvoices") return a.days <= 0;
  return false;
}

type Draft = { key: string; title: string; data: TaskData };

function toDraft(a: Alert): Draft {
  const urgent = a.level === "overdue" && a.days < -14;
  return {
    key: a.key,
    title: a.tab === "trips" ? a.title : `${TAB_PREFIX[a.tab]}: ${a.title}`,
    data: {
      source: "alert",
      alertKey: a.key,
      alertHref: a.href,
      description: [a.detail, `Alertă: ${ALERT_TABS[a.tab]}${a.badge ? ` · ${a.badge}` : ""}`].filter(Boolean).join("\n"),
      priority: urgent ? "urgent" : a.level === "overdue" || a.tab === "trips" ? "high" : "normal",
      dueDate: a.date,
      assigneeId: a.assignee?.id,
      assigneeName: a.assignee?.name,
    },
  };
}

type TaskRec = TmsRecord<TaskData>;

/** Drafts that need a new task, given the existing auto tasks. */
function plan(alerts: Alert[], existing: TaskRec[], now: number): Draft[] {
  const byKey = new Map<string, TaskRec[]>();
  for (const t of existing) if (t.data.alertKey) byKey.set(t.data.alertKey, [...(byKey.get(t.data.alertKey) ?? []), t]);
  const out: Draft[] = [];
  const seen = new Set<string>();
  for (const a of alerts) {
    if (!isImportant(a) || seen.has(a.key)) continue;
    seen.add(a.key);
    const tasks = byKey.get(a.key) ?? [];
    if (tasks.some((t) => !t.archived && t.status !== "done")) continue;
    const closedAt = Math.max(0, ...tasks.map((t) => Date.parse(t.updatedAt)).filter(Number.isFinite));
    if (tasks.length && now - closedAt < REOPEN_AFTER_DAYS * DAY) continue;
    out.push(toDraft(a));
  }
  return out;
}

const loadAutoTasks = async (store: TmsStore) => (await store.list<TaskData>("task", { where: { source: "alert" }, archived: "all", limit: 5000 })).rows;

export type SyncResult = { created: number; skipped?: "demo" | "disabled" | "throttled" };

/**
 * Creates the missing auto tasks. `throttleMs` > 0 makes it a no-op when it already ran recently (used on page renders).
 * Never throws: failures are logged and reported as created = 0.
 */
export async function syncAlertTasks(store: TmsStore, actor: Actor = ALERT_TASK_ACTOR, opts: { alerts?: Alert[]; throttleMs?: number } = {}): Promise<SyncResult> {
  if (isDemoStore(store)) return { created: 0, skipped: "demo" };
  try {
    if (!(await getAlertTasksEnabled(store))) return { created: 0, skipped: "disabled" };
    const now = Date.now();
    if (opts.throttleMs) {
      const { lastRunAt } = await getSetting<{ lastRunAt?: number }>(store, "alert_tasks_sync", {});
      if (lastRunAt && now - lastRunAt < opts.throttleMs) return { created: 0, skipped: "throttled" };
    }
    await saveSetting(store, "alert_tasks_sync", { lastRunAt: now }, actor); // claim first, so parallel renders don't both run
    const drafts = plan(opts.alerts ?? (await computeAlerts(store)), await loadAutoTasks(store), now);
    for (const d of drafts) await store.insert<TaskData>("task", { title: d.title, status: "todo", data: JSON.parse(JSON.stringify(d.data)) as TaskData }, actor, "Task creat automat din alertă");
    return { created: drafts.length };
  } catch (err) {
    console.error("[alert-tasks]", err instanceof Error ? err.message : "error");
    return { created: 0 };
  }
}

/** Demo mode: the tasks that would be created, as virtual records (ids start with "auto:"). */
export async function virtualAlertTasks(store: TmsStore, alerts?: Alert[]): Promise<TaskRec[]> {
  if (!(await getAlertTasksEnabled(store))) return [];
  const now = Date.now();
  const iso = new Date(now).toISOString();
  return plan(alerts ?? (await computeAlerts(store)), await loadAutoTasks(store), now).map((d) => ({
    id: `auto:${d.key}`,
    kind: "task" as const,
    status: "todo",
    title: d.title,
    data: d.data,
    archived: false,
    createdAt: iso,
    updatedAt: iso,
  }));
}
