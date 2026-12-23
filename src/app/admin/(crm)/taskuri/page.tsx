import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Archive, CalendarClock, Link2, Pencil, Plus, User } from "lucide-react";
import { Badge, FilterBar, FilterSelect, Field, PageHeader, Panel, qs, SelectOptions } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { activeUsers } from "@/lib/admin/data";
import { SYNC_THROTTLE_MS, isDemoStore, syncAlertTasks, virtualAlertTasks } from "@/lib/tms/alert-tasks";
import { daysUntil, fmtDate } from "@/lib/tms/format";
import { TASK_PRIORITY, TASK_STATUS, type OrderData, type TaskData } from "@/lib/tms/kinds";
import type { Tone } from "@/lib/tms/status";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { archiveTask, moveTask, saveTask } from "./actions";

export const metadata: Metadata = { title: "Panou task-uri" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const BASE = "/admin/taskuri";
const PRIORITY_TONE: Record<keyof typeof TASK_PRIORITY, Tone> = { low: "grey", normal: "blue", high: "amber", urgent: "red" };
const COLUMN_TONE: Record<keyof typeof TASK_STATUS, Tone> = { todo: "grey", doing: "blue", waiting: "amber", done: "green" };
const COLUMN_CAP = 40;
const REL_HREF: Record<string, string> = { order: "/admin/comenzi", client: "/admin/clienti", carrier: "/admin/transportatori", vehicle: "/admin/flota", driver: "/admin/angajati", incident: "/admin/incidente", quote: "/admin/cotatii", invoice: "/admin/facturi" };
const STATUS_KEYS = Object.keys(TASK_STATUS) as (keyof typeof TASK_STATUS)[];

export default async function TasksPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const who = one(sp.who) === "mine" ? "mine" : "all";
  const priority = one(sp.priority);
  const editId = one(sp.edit);
  const isNew = one(sp.new) === "1";
  const { store, user, actor } = await tms();
  const meId = user.id ?? "me";
  const demo = isDemoStore(store);
  if (!demo) await syncAlertTasks(store, actor, { throttleMs: SYNC_THROTTLE_MS });

  const [{ rows }, users, orders] = await Promise.all([
    store.list<TaskData>("task", { search: q || undefined, limit: 500, order: "updated_desc" }),
    activeUsers(),
    isNew || editId ? store.list<OrderData>("order", { limit: 100, order: "created_desc" }) : Promise.resolve({ rows: [] as TmsRecord<OrderData>[], total: 0 }),
  ]);
  const virtual = demo ? await virtualAlertTasks(store) : [];
  const tasks = [...rows, ...virtual].filter((t) => {
    if (q && t.id.startsWith("auto:") && !`${t.title} ${t.data.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (priority && t.data.priority !== priority) return false;
    if (who === "mine" && t.data.assigneeId !== meId && t.data.assigneeName !== user.name) return false;
    return true;
  });
  const byStatus = (s: string) =>
    tasks
      .filter((t) => (t.status && t.status in TASK_STATUS ? t.status : "todo") === s)
      .sort((a, b) => (a.data.dueDate ?? "9999").localeCompare(b.data.dueDate ?? "9999"));

  const editing = editId ? rows.find((t) => t.id === editId) : undefined;
  const showForm = isNew || !!editing;
  const assignees = users.some((u) => u.id === meId) ? users : [{ id: meId, name: user.name }, ...users];
  const pre = { kind: one(sp.kind), rid: one(sp.rid), label: one(sp.label) };
  const rel = editing?.data.related ?? (pre.kind && pre.rid ? { kind: pre.kind, id: pre.rid, label: pre.label || pre.kind } : undefined);

  return (
    <>
      <PageHeader
        title="Panou task-uri"
        subtitle="Ce ai de făcut tu și echipa: mută cardurile între coloane pe măsură ce avansezi."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Task-uri" }]}
        actions={
          <Link href={`${BASE}${qs(sp, { new: 1, edit: undefined })}`} className="a-btn a-btn-primary">
            <Plus size={15} /> Task nou
          </Link>
        }
      />
      <Panel flush className="mb-6">
        <FilterBar action={BASE} q={q} placeholder="Caută în task-uri…">
          <FilterSelect
            name="who"
            value={who === "mine" ? "mine" : ""}
            label="Responsabil"
            options={[["mine", "Ale mele"]]}
          />
          <FilterSelect name="priority" value={priority} label="Prioritate" options={TASK_PRIORITY} />
        </FilterBar>
      </Panel>

      <div className={showForm ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]" : ""}>
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {STATUS_KEYS.map((s, idx) => {
            const col = byStatus(s);
            return (
              <section key={s} className="a-panel flex min-w-0 flex-col" aria-label={TASK_STATUS[s]}>
                <div className="a-panel-head">
                  <h2 className="a-h2 flex items-center gap-2">
                    {TASK_STATUS[s]} <Badge tone={COLUMN_TONE[s]}>{col.length}</Badge>
                  </h2>
                </div>
                <ul className="flex flex-1 flex-col gap-3 p-3">
                  {col.slice(0, COLUMN_CAP).map((t) => {
                    const d = t.data;
                    const isVirtual = t.id.startsWith("auto:");
                    const auto = d.source === "alert";
                    const days = d.dueDate ? daysUntil(d.dueDate) : null;
                    const overdue = days !== null && days < 0 && s !== "done";
                    const prev = STATUS_KEYS[idx - 1];
                    const next = STATUS_KEYS[idx + 1];
                    return (
                      <li key={t.id} className="rounded-xl border border-line bg-surface p-3">
                        <div className="flex items-start justify-between gap-2">
                          <p className="min-w-0 break-words text-[0.9375rem] font-medium text-ink">{t.title}</p>
                          <span className="flex shrink-0 flex-wrap justify-end gap-1">
                            {auto ? <Badge tone="violet">Automat</Badge> : null}
                            <Badge tone={PRIORITY_TONE[d.priority] ?? "grey"}>{TASK_PRIORITY[d.priority] ?? d.priority}</Badge>
                          </span>
                        </div>
                        {d.description ? <p className="mt-1.5 line-clamp-2 text-[0.8125rem] text-ink-3">{d.description}</p> : null}
                        <div className="mt-2 space-y-1 text-[0.8125rem] text-ink-3">
                          {d.dueDate ? (
                            <p className="flex items-center gap-1.5" style={overdue ? { color: "var(--tone-red-fg)" } : undefined}>
                              <CalendarClock size={13} aria-hidden /> {fmtDate(d.dueDate)}
                              {overdue ? " · întârziat" : ""}
                            </p>
                          ) : null}
                          {d.assigneeName ? (
                            <p className="flex items-center gap-1.5">
                              <User size={13} aria-hidden /> {d.assigneeName}
                            </p>
                          ) : null}
                          {d.alertHref ? (
                            <p className="flex items-center gap-1.5">
                              <Link2 size={13} aria-hidden />
                              <Link href={d.alertHref} className="row-link min-w-0 truncate">
                                Deschide înregistrarea
                              </Link>
                            </p>
                          ) : null}
                          {d.related ? (
                            <p className="flex items-center gap-1.5">
                              <Link2 size={13} aria-hidden />
                              <Link href={`${REL_HREF[d.related.kind] ?? "/admin"}/${d.related.id}`} className="row-link min-w-0 truncate">
                                {d.related.label}
                              </Link>
                            </p>
                          ) : null}
                        </div>
                        {isVirtual ? (
                          <p className="mt-3 border-t border-line pt-2 text-[0.75rem] text-ink-3">Task automat (mod demo: nu se salvează).</p>
                        ) : (
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2">
                          <span className="flex items-center gap-1">
                            {prev ? (
                              <ActionButton action={moveTask} fields={{ id: t.id, status: prev }} className="a-btn a-btn-sm a-btn-icon" title={`Mută în „${TASK_STATUS[prev]}”`}>
                                <ArrowLeft size={14} aria-label={`Mută în ${TASK_STATUS[prev]}`} />
                              </ActionButton>
                            ) : null}
                            {next ? (
                              <ActionButton action={moveTask} fields={{ id: t.id, status: next }} className="a-btn a-btn-sm a-btn-icon" title={`Mută în „${TASK_STATUS[next]}”`}>
                                <ArrowRight size={14} aria-label={`Mută în ${TASK_STATUS[next]}`} />
                              </ActionButton>
                            ) : null}
                          </span>
                          <span className="flex items-center gap-1">
                            <Link href={`${BASE}${qs(sp, { edit: t.id, new: undefined })}`} className="a-btn a-btn-sm a-btn-ghost a-btn-icon" aria-label="Modifică task-ul">
                              <Pencil size={14} />
                            </Link>
                            <ActionButton action={archiveTask} fields={{ id: t.id }} confirm="Arhivezi task-ul?" className="a-btn a-btn-sm a-btn-ghost a-btn-icon">
                              <Archive size={14} aria-label="Arhivează task-ul" />
                            </ActionButton>
                          </span>
                        </div>
                        )}
                      </li>
                    );
                  })}
                  {col.length === 0 ? <li className="px-2 py-6 text-center text-[0.8125rem] text-ink-3">Niciun task</li> : null}
                  {col.length > COLUMN_CAP ? <li className="text-center text-[0.8125rem] text-ink-3">+ încă {col.length - COLUMN_CAP}</li> : null}
                </ul>
              </section>
            );
          })}
        </div>

        {showForm ? (
          <aside className="max-xl:order-first">
            <ActionForm key={editing?.id ?? "new"} action={saveTask} className="contents">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              {rel ? (
                <>
                  <input type="hidden" name="relKind" value={rel.kind} />
                  <input type="hidden" name="relId" value={rel.id} />
                  <input type="hidden" name="relLabel" value={rel.label} />
                </>
              ) : null}
              <Panel title={editing ? "Modifică task-ul" : "Task nou"} actions={<Link href={`${BASE}${qs(sp, { new: undefined, edit: undefined, kind: undefined, rid: undefined, label: undefined })}`} className="a-btn a-btn-sm a-btn-ghost">Închide</Link>}>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Titlu" name="title" required className="col-span-2">
                    <input id="title" name="title" defaultValue={editing?.title} className="a-input" required />
                    <FieldError name="title" />
                  </Field>
                  <Field label="Descriere" name="description" className="col-span-2">
                    <textarea id="description" name="description" defaultValue={editing?.data.description} className="a-textarea" rows={3} />
                  </Field>
                  <Field label="Prioritate" name="priority" required className="col-span-1">
                    <select id="priority" name="priority" defaultValue={editing?.data.priority ?? "normal"} className="a-select">
                      <SelectOptions options={TASK_PRIORITY} />
                    </select>
                    <FieldError name="priority" />
                  </Field>
                  <Field label="Status" name="status" className="col-span-1">
                    <select id="status" name="status" defaultValue={editing?.status ?? "todo"} className="a-select">
                      <SelectOptions options={TASK_STATUS} />
                    </select>
                  </Field>
                  <Field label="Termen" name="dueDate" className="col-span-1">
                    <input id="dueDate" name="dueDate" type="date" defaultValue={editing?.data.dueDate} className="a-input" />
                    <FieldError name="dueDate" />
                  </Field>
                  <Field label="Responsabil" name="assigneeId" className="col-span-1">
                    <select id="assigneeId" name="assigneeId" defaultValue={editing?.data.assigneeId ?? (editing ? "" : meId)} className="a-select">
                      <option value="">— nealocat —</option>
                      {assignees.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {!rel ? (
                    <Field label="Legat de comanda" name="relId" className="col-span-2" hint="Opțional.">
                      <select id="relId" name="relId" defaultValue="" className="a-select">
                        <option value="">— fără —</option>
                        {orders.rows.map((o) => (
                          <option key={o.id} value={o.id}>
                            {[o.number, o.title].filter(Boolean).join(" · ") || o.id.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                      <input type="hidden" name="relKind" value="order" />
                    </Field>
                  ) : (
                    <p className="col-span-2 text-[0.8125rem] text-ink-3">Legat de: {rel.label}</p>
                  )}
                </div>
                <div className="mt-4 flex justify-end">
                  <SubmitButton>{editing ? "Salvează" : "Adaugă task-ul"}</SubmitButton>
                </div>
              </Panel>
            </ActionForm>
          </aside>
        ) : null}
      </div>
    </>
  );
}
