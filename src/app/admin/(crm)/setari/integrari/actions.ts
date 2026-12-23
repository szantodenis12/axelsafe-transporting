"use server";

import { revalidatePath } from "next/cache";
import { isAdminDemo } from "@/lib/admin/demo";
import { guard, type ActionState } from "@/lib/tms/forms";
import { bumpGeneration } from "@/lib/mcp/oauth";
import { tms } from "@/lib/tms/store";

/** Invalidates every Claude access / refresh token (admin only). Users have to connect again. */
export async function disconnectClaude(): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    if (user.role !== "admin") return { error: "Doar administratorii pot deconecta Claude." };
    if (isAdminDemo()) return { error: "Mod demo — doar citire." };
    await bumpGeneration(store, actor);
    revalidatePath("/admin/setari/integrari");
    return { ok: true, message: "Toate sesiunile Claude au fost deconectate." };
  });
}
