/**
 * Picks the TMS store and guards every access with the admin session. SERVER ONLY.
 *
 *   ADMIN_DEMO=1                              → bundled fictitious demo data, read-only (works on Vercel without a DB)
 *   TMS_DRIVER=local (dev only)               → .data/tms.json  (safe sandbox; never touches the real database)
 *   SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY  → Supabase (tables from supabase/migrations/0003_tms.sql)
 *   LEADS_DRIVER=local (dev only)             → .data/tms.json
 */
import { cache } from "react";
import { actorOf, requireAdmin, type CurrentUser } from "@/lib/admin/auth";
import { isAdminDemo } from "@/lib/admin/demo";
import { TmsNotConfiguredError, type Actor, type TmsStore } from "./types";

if (typeof window !== "undefined") {
  throw new Error("lib/tms/store must never be bundled for the browser");
}

let instance: TmsStore | null | undefined;

export async function getTmsStore(): Promise<TmsStore | null> {
  if (instance !== undefined) return instance;
  if (isAdminDemo()) {
    const { DemoTmsStore } = await import("./drivers/demo");
    return (instance = new DemoTmsStore());
  }
  const dev = process.env.NODE_ENV !== "production";
  if (dev && process.env.TMS_DRIVER === "local") {
    const { LocalTmsStore } = await import("./drivers/local");
    return (instance = new LocalTmsStore());
  }
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) {
    const [{ supabaseClient }, { SupabaseTmsStore }] = await Promise.all([import("@/lib/leads/drivers/supabase"), import("./drivers/supabase")]);
    return (instance = new SupabaseTmsStore(supabaseClient(url, key)));
  }
  if (dev && process.env.LEADS_DRIVER === "local") {
    const { LocalTmsStore } = await import("./drivers/local");
    return (instance = new LocalTmsStore());
  }
  return (instance = null);
}

export type TmsContext = { store: TmsStore; user: CurrentUser; actor: Actor };

/** Requires an admin session, then the configured store (throws TmsNotConfiguredError otherwise). */
export const tms = cache(async (): Promise<TmsContext> => {
  const user = await requireAdmin();
  const store = await getTmsStore();
  if (!store) throw new TmsNotConfiguredError("Baza de date nu este configurată (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).");
  return { store, user, actor: actorOf(user) };
});
