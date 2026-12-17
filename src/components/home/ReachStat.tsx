import { Reveal } from "@/components/ui/Reveal";

/**
 * "Together with our 30+ partners, every month we cover more than / 1 million km / on European routes":
 * a small line, the big figure, and a small line centred under the figure (client layout, 17.12.2026).
 */
export function ReachStat({ before, value, after }: { before: string; value: string; after: string }) {
  return (
    <Reveal className="mx-auto flex max-w-[60rem] flex-col items-center text-center" data-speed="0.04">
      {/* a route between two points, drawn like the approach-section glyphs */}
      <svg viewBox="0 0 64 32" className="mb-6 h-10 w-20 text-accent" fill="none" stroke="currentColor" strokeWidth="0.9" aria-hidden>
        <circle cx="6" cy="24" r="3.5" />
        <circle cx="58" cy="8" r="3.5" />
        <path d="M9.5 24 C24 24 22 8 32 8 S42 24 54.5 9" strokeDasharray="2 3" />
        <path d="M4 30h56" strokeOpacity=".28" />
      </svg>
      <p className="t-lead text-balance">{before}</p>
      <p className="mt-3 whitespace-nowrap text-[clamp(3.25rem,10vw,8.5rem)] leading-[0.95] font-light tracking-[-0.045em] text-ink">{value}</p>
      <p className="mt-4 text-[clamp(1rem,1.3vw,1.1875rem)] text-ink-2">{after}</p>
    </Reveal>
  );
}
