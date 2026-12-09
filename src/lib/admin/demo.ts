/**
 * Demo mode for showing the platform before a database exists (Vercel preview):
 *   ADMIN_DEMO=1            → TMS reads the bundled fictitious data (read-only), the site-lead CRM and the
 *                             user accounts are switched off, login uses the shared password only.
 *   ADMIN_DEMO_PASSWORD     → that shared password (falls back to ADMIN_PASSWORD).
 * Remove ADMIN_DEMO once Supabase is connected and migration 0003 is applied.
 */
export const isAdminDemo = () => process.env.ADMIN_DEMO === "1";

export const sharedPassword = () => (isAdminDemo() ? process.env.ADMIN_DEMO_PASSWORD?.trim() : undefined) || process.env.ADMIN_PASSWORD?.trim() || undefined;
