import { fmtNum } from "@/lib/tms/format";

export type MonthPoint = { label: string; revenue: number; cost: number };

const W = 480;
const H = 232;
const PAD = { l: 46, r: 8, t: 10, b: 26 };

const compact = new Intl.NumberFormat("ro-RO", { notation: "compact", maximumFractionDigits: 1 });

/** 1.2 → 2, 37 → 40, 830 → 1000 … a pleasant axis maximum. */
function niceMax(v: number) {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * exp;
}

/** Grouped bars (revenue vs cost) per month, drawn as plain SVG. Colours come from the theme tokens. */
export function MonthlyChart({ data, currency }: { data: MonthPoint[]; currency: string }) {
  const max = niceMax(Math.max(0, ...data.flatMap((d) => [d.revenue, d.cost])));
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const groupW = plotW / Math.max(1, data.length);
  const barW = Math.min(24, groupW * 0.3);
  const y = (v: number) => PAD.t + plotH - (Math.max(0, v) / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const summary = data.map((d) => `${d.label}: venit ${fmtNum(d.revenue)}, cost ${fmtNum(d.cost)} ${currency}`).join("; ");

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Venit și cost pe ultimele luni, în ${currency}. ${summary}`} className="block h-auto w-full text-ink-3" preserveAspectRatio="xMidYMid meet">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity={t === 0 ? 0.35 : 0.14} strokeDasharray={t === 0 ? undefined : "3 4"} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="currentColor" className="tabular">
              {compact.format(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.l + groupW * i + groupW / 2;
          const bars = [
            { v: d.revenue, x: cx - barW - 2, fill: "var(--tone-blue-solid)", name: "Venit" },
            { v: d.cost, x: cx + 2, fill: "var(--tone-amber-solid)", name: "Cost" },
          ];
          return (
            <g key={d.label}>
              {bars.map((b) => {
                const top = y(b.v);
                const h = Math.max(b.v > 0 ? 2 : 0, PAD.t + plotH - top);
                return (
                  <rect key={b.name} className="a-bar" style={{ animationDelay: `${i * 70 + (b.name === "Cost" ? 35 : 0)}ms` }} x={b.x} y={PAD.t + plotH - h} width={barW} height={h} rx={3} fill={b.fill}>
                    <title>{`${d.label} · ${b.name}: ${fmtNum(b.v)} ${currency}`}</title>
                  </rect>
                );
              })}
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="11.5" fill="currentColor">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8125rem] text-ink-2">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--tone-blue-solid)" }} /> Venit
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: "var(--tone-amber-solid)" }} /> Cost
        </span>
        <span className="text-ink-3">sume în {currency}</span>
      </div>
    </div>
  );
}
