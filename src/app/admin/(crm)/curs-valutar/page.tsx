import type { Metadata } from "next";
import { Coins } from "lucide-react";
import { DataTable, EmptyState, Notice, PageHeader, Panel, type Column } from "@/components/admin/kit";
import { fmtDate, fmtNum } from "@/lib/tms/format";
import { bnrHistory, type FxDay } from "@/lib/tms/fx";
import { tms } from "@/lib/tms/store";
import { Converter } from "./Converter";

export const metadata: Metadata = { title: "Curs valutar" };

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "HUF"] as const;
const dec = (c: string) => (c === "HUF" ? 5 : 4);

function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 34;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`);
  const last = pts[pts.length - 1].split(",");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label} className="block">
      <polyline points={pts.join(" ")} fill="none" stroke="var(--tone-blue-solid)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill="var(--tone-blue-solid)" />
    </svg>
  );
}

export default async function FxPage() {
  await tms();
  const days: FxDay[] = await bnrHistory();
  const latest = days[0];
  const prev = days[1];
  const asc = [...days].reverse();

  const columns: Column<FxDay>[] = [
    { key: "date", label: "Data", render: (d) => <span className="tabular whitespace-nowrap">{fmtDate(d.date)}</span> },
    ...CURRENCIES.map((c) => ({ key: c, label: c, num: true, render: (d: FxDay) => <span className="tabular">{d.rates[c] ? fmtNum(d.rates[c], dec(c)) : "—"}</span> })),
  ];

  return (
    <>
      <PageHeader title="Curs valutar" subtitle="Cursul oficial BNR (RON pentru 1 unitate de valută). Se folosește la facturile în valută." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Utilitare" }, { label: "Curs valutar" }]} />
      {!latest ? (
        <Panel>
          <EmptyState icon={Coins} title="Cursul BNR nu este disponibil acum" text="Nu am putut citi cursul de pe bnr.ro. Încearcă din nou în câteva minute; la facturi poți introduce cursul manual." />
        </Panel>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {CURRENCIES.map((c) => {
              const v = latest.rates[c];
              const p = prev?.rates[c];
              const delta = v && p ? ((v - p) / p) * 100 : null;
              return (
                <div key={c} className="a-tile p-5">
                  <div className="flex items-baseline justify-between">
                    <p className="a-label">{c} / RON</p>
                    {delta != null ? (
                      <span className="tabular text-[0.8125rem]" style={{ color: delta > 0 ? "var(--tone-red-fg)" : delta < 0 ? "var(--tone-green-fg)" : undefined }} title="Față de ziua anterioară">
                        {delta > 0 ? "+" : ""}{fmtNum(delta, 2)}%
                      </span>
                    ) : null}
                  </div>
                  <p className="a-num mt-2">{v ? fmtNum(v, dec(c)) : "—"}</p>
                  <div className="mt-3">
                    <Sparkline values={asc.map((d) => d.rates[c]).filter((x): x is number => typeof x === "number")} label={`Evoluția ${c} în ultimele ${days.length} zile`} />
                  </div>
                  <p className="mt-1 text-[0.75rem] text-ink-3">Curs din {fmtDate(latest.date)}</p>
                </div>
              );
            })}
          </div>
          <Panel title="Convertor" subtitle="La cursul BNR de mai sus.">
            <Converter currencies={[...CURRENCIES]} />
          </Panel>
          <Panel title={`Ultimele ${days.length} zile`} flush>
            <DataTable columns={columns} rows={days} rowKey={(d) => d.date} />
          </Panel>
          <Notice tone="blue">BNR publică cursul în zilele lucrătoare, în jurul orei 13:00. Pentru o factură emisă într-o zi liberă se folosește ultimul curs publicat.</Notice>
        </div>
      )}
    </>
  );
}
