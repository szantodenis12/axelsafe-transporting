import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin/auth";
import { StaticShell } from "@/components/admin/shell/Shell";
import { ShellData } from "@/components/admin/shell/ShellData";
import { Skeleton } from "@/components/admin/ui";

/**
 * Platform shell: navy sidebar grouped like Quick Cargo (≥ lg) / drawer (< lg) + top bar + content.
 * The static frame renders instantly; the session check and counters stream in behind <Suspense>
 * (cookies() is a request-time API under Cache Components). Every page re-checks the session too.
 */
export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <StaticShell>
          <Skeleton />
        </StaticShell>
      }
    >
      <ShellData>
        <Suspense fallback={<Skeleton />}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </ShellData>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
