import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileWarning, PackageX } from "lucide-react";
import { PageHeader } from "@/components/admin/kit";
import { allowedReportKeys } from "@/lib/admin/access";
import { tms } from "@/lib/tms/store";
import { REPORTS, REPORT_GROUPS } from "./_lib/registry";

export const metadata: Metadata = { title: "Rapoarte" };

export default async function ReportsHub() {
  const { user } = await tms();
  const allowed = allowedReportKeys(user.role);
  const reports = REPORTS.filter((r) => !allowed || allowed.includes(r.key));
  const extra = [
    { href: "/admin/comenzi/nefacturate", title: "Comenzi nefacturate", text: "Comenzi finalizate care nu au încă factură.", icon: PackageX },
    { href: "/admin/comenzi/documente-lipsa", title: "Comenzi cu documente lipsă", text: "Comenzi la care lipsesc CMR, POD sau factura transportatorului.", icon: FileWarning },
  ];
  return (
    <>
      <PageHeader title="Rapoarte" subtitle="Alege un raport, setează perioada și exportă rezultatul în CSV." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Rapoarte" }]} />
      {REPORT_GROUPS.filter((g) => reports.some((r) => r.group === g.key)).map((g) => (
        <section key={g.key} className="mb-8" aria-labelledby={`g-${g.key}`}>
          <div className="mb-3">
            <h2 id={`g-${g.key}`} className="a-h2">
              {g.label}
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-ink-3">{g.text}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {reports.filter((r) => r.group === g.key).map((r) => (
              <Link key={r.key} href={`/admin/rapoarte/${r.key}`} className="a-tile group flex items-start gap-4 p-5">
                <span className="a-icon" data-tone={r.tone}>
                  <r.icon size={19} strokeWidth={1.7} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2 text-[0.9375rem] font-medium text-ink">
                    {r.title}
                    <ArrowRight size={15} aria-hidden className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="mt-1 block text-[0.8125rem] leading-relaxed text-ink-3">{r.subtitle}</span>
                </span>
              </Link>
            ))}
            {g.key === "comenzi" && !allowed
              ? extra.map((r) => (
                  <Link key={r.href} href={r.href} className="a-tile group flex items-start gap-4 p-5">
                    <span className="a-icon" data-tone="grey">
                      <r.icon size={19} strokeWidth={1.7} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2 text-[0.9375rem] font-medium text-ink">
                        {r.title}
                        <ArrowRight size={15} aria-hidden className="shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5" />
                      </span>
                      <span className="mt-1 block text-[0.8125rem] leading-relaxed text-ink-3">{r.text}</span>
                    </span>
                  </Link>
                ))
              : null}
          </div>
        </section>
      ))}
    </>
  );
}
