import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/admin/kit/client";

/** Toolbar above every print document (hidden when printing). */
export function PrintToolbar({ backHref, backLabel = "Înapoi la comandă", title }: { backHref: string; backLabel?: string; title?: string }) {
  return (
    <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <Link href={backHref} className="a-btn">
        <ArrowLeft size={15} /> {backLabel}
      </Link>
      {title ? <span className="text-[0.875rem] text-ink-3">{title}</span> : null}
      <PrintButton />
    </div>
  );
}
