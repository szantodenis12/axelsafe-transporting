import { connection } from "next/server";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/admin/auth";
import { isAdminDemo } from "@/lib/admin/demo";
import { leadStats } from "@/lib/admin/data";
import { initials } from "@/lib/admin/format";
import { ROLE_LABEL } from "@/lib/leads/labels";
import { computeAlerts } from "@/lib/tms/alerts";
import { getTmsStore } from "@/lib/tms/store";
import { Shell, type ShellCounts, type ShellUser } from "./Shell";

/** Request-time: verifies the session and reads the sidebar counters. Never fails the page on a counter error. */
export async function ShellData({ children }: { children: ReactNode }) {
  await connection();
  const current = await getCurrentUser();
  const user: ShellUser | undefined = current
    ? { name: current.name, role: current.fallback && current.role !== "accounting" ? "Parolă comună" : ROLE_LABEL[current.role], initials: initials(current.name), roleKey: current.role }
    : undefined;
  const counts: ShellCounts = {};
  if (current) {
    await Promise.all([
      (async () => {
        try {
          const s = await leadStats();
          if (s) counts.leadsNew = (s.byType.quote.byStatus.new ?? 0) + (s.byType.callback.byStatus.new ?? 0) + (s.byType.carrier.byStatus.new ?? 0);
        } catch (err) {
          if (err && typeof err === "object" && "digest" in err) throw err;
        }
      })(),
      (async () => {
        try {
          const store = await getTmsStore();
          if (!store) return;
          const [tasks, orders, efactura, alerts] = await Promise.all([
            store.list("task", { status: ["todo", "doing", "waiting"], limit: 1 }),
            store.list("order", { status: ["pending", "in_progress", "loaded", "unloaded", "docs_pending"], limit: 1 }),
            store.list("invoice", { where: { efactura: "not_validated" }, limit: 1 }),
            computeAlerts(store),
          ]);
          counts.tasks = tasks.total;
          counts.ordersActive = orders.total;
          counts.efactura = efactura.total;
          counts.alerts = alerts.length;
          counts.invoicesOverdue = alerts.filter((a) => a.tab === "invoices" && a.level === "overdue").length;
        } catch (err) {
          if (err && typeof err === "object" && "digest" in err) throw err;
          console.error("[admin] shell counts failed:", err instanceof Error ? err.message : err);
        }
      })(),
    ]);
  }
  return (
    <Shell counts={counts} user={user} demo={isAdminDemo()}>
      {children}
    </Shell>
  );
}
