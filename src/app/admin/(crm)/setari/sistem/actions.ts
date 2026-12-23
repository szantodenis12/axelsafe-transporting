"use server";

import { revalidatePath } from "next/cache";
import { bool, guard, type ActionState } from "@/lib/tms/forms";
import { saveSetting } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";

export async function saveAlertTasksSetting(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await saveSetting(store, "alert_tasks", { enabled: bool(fd, "enabled") }, actor);
    revalidatePath("/admin/setari/sistem");
    return { ok: true, message: "Setarea a fost salvată." };
  });
}

export async function saveGpsAutoStatusSetting(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const radius = Number(String(fd.get("radiusKm") ?? "2").replace(",", "."));
    const radiusKm = Number.isFinite(radius) && radius > 0 ? Math.min(25, Math.max(0.2, radius)) : 2;
    await saveSetting(store, "gps_auto_status", { enabled: bool(fd, "enabled"), radiusKm }, actor);
    revalidatePath("/admin/setari/sistem");
    return { ok: true, message: "Setarea a fost salvată." };
  });
}
