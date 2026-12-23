import type { Tone } from "@/lib/tms/status";

/** Thin progress bar (0–100). Tone follows the trip status (green / amber / red) or blue by default. */
export function TripProgressBar({ pct, tone = "blue", className = "", label }: { pct: number; tone?: Tone; className?: string; label?: string }) {
  const v = Math.min(100, Math.max(0, pct));
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-[var(--tone-grey-bg)] ${className}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label ?? "Progres cursă"}>
      <div className="h-full rounded-full" style={{ width: `${v}%`, background: `var(--tone-${tone}-solid)` }} />
    </div>
  );
}
