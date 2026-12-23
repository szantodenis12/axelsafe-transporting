import { Lock, LockOpen } from "lucide-react";
import { lockReason, LOCK_NOTICE_TEXT, LOCK_NOTICE_TITLE, LOCK_OWNER_NOTICE } from "@/lib/tms/lock";
import type { TmsKind } from "@/lib/tms/types";

/**
 * Banner for finalized (locked) orders / invoices. Renders nothing for unlocked records.
 * Non-owners: red-ish lock notice. Owners: a smaller amber "you are editing a finalized record" notice.
 */
export function LockNotice({ kind, rec, isOwner, className = "mb-5" }: { kind: TmsKind; rec: { status?: string | null; data?: unknown }; isOwner: boolean; className?: string }) {
  const reason = lockReason(kind, rec);
  if (!reason) return null;
  const tone = isOwner ? "amber" : "red";
  const Icon = isOwner ? LockOpen : Lock;
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border ${isOwner ? "px-3 py-2 text-[0.8125rem]" : "px-4 py-3 text-[0.875rem]"} ${className}`}
      style={{ background: `var(--tone-${tone}-bg)`, borderColor: `color-mix(in srgb, var(--tone-${tone}-solid) 30%, transparent)`, color: `var(--tone-${tone}-fg)` }}
    >
      <Icon size={isOwner ? 15 : 18} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        {isOwner ? (
          <p>
            <span className="font-medium">{reason}.</span> {LOCK_OWNER_NOTICE}
          </p>
        ) : (
          <>
            <p className="font-medium">{LOCK_NOTICE_TITLE}</p>
            <p className="mt-0.5 opacity-90">
              {reason}. {LOCK_NOTICE_TEXT}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** Small lock icon for list rows. */
export function LockIcon({ title = "Finalizată — blocată" }: { title?: string }) {
  return <Lock size={13} aria-label={title} className="inline-block align-[-2px] text-ink-3" />;
}
