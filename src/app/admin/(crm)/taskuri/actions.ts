"use server";

import { revalidatePath } from "next/cache";
import { activeUsers } from "@/lib/admin/data";
import { tms } from "@/lib/tms/store";
import { clean, guard, isIsoDate, req, str, type ActionState } from "@/lib/tms/forms";
import { TASK_PRIORITY, TASK_STATUS, type TaskData } from "@/lib/tms/kinds";

const BASE = "/admin/taskuri";

export async function saveTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = str(fd, "id");
    const title = req(fd, "title");
    const priority = req(fd, "priority");
    const status = req(fd, "status") || "todo";
    const due = str(fd, "dueDate");
    const fieldErrors: Record<string, string> = {};
    if (!title) fieldErrors.title = "Completează titlul.";
    if (!(priority in TASK_PRIORITY)) fieldErrors.priority = "Alege prioritatea.";
    if (!(status in TASK_STATUS)) fieldErrors.status = "Alege statusul.";
    if (due && !isIsoDate(due)) fieldErrors.dueDate = "Dată invalidă.";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const assigneeId = str(fd, "assigneeId");
    let assigneeName: string | undefined;
    if (assigneeId) {
      if (assigneeId === (user.id ?? "me")) assigneeName = user.name;
      else assigneeName = (await activeUsers()).find((u) => u.id === assigneeId)?.name;
    }
    const relKind = str(fd, "relKind");
    const relId = str(fd, "relId");
    let relLabel = str(fd, "relLabel");
    if (relKind && relId && !relLabel) {
      const target = await store.get(relId);
      relLabel = target ? [target.number, target.title].filter(Boolean).join(" · ") || relKind : relKind;
    }
    const fields = {
      description: str(fd, "description"),
      priority: priority as keyof typeof TASK_PRIORITY,
      dueDate: due,
      assigneeId: assigneeName ? assigneeId : undefined,
      assigneeName,
      related: relKind && relId ? { kind: relKind, id: relId, label: relLabel ?? relKind } : undefined,
    };
    if (id) {
      await store.update<TaskData>(id, { title, status, data: fields }, actor);
    } else {
      await store.insert<TaskData>("task", { title, status, data: clean(fields) }, actor);
    }
    revalidatePath(BASE);
    return { ok: true, message: id ? "Task-ul a fost salvat." : "Task-ul a fost adăugat.", redirectTo: BASE };
  });
}

export async function moveTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const status = req(fd, "status");
    if (!(status in TASK_STATUS)) return { error: "Status invalid." };
    await store.update(req(fd, "id"), { status }, actor, { action: "status", message: TASK_STATUS[status as keyof typeof TASK_STATUS] });
    revalidatePath(BASE);
    return { ok: true };
  });
}

export async function archiveTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath(BASE);
    return { ok: true, redirectTo: BASE };
  });
}
