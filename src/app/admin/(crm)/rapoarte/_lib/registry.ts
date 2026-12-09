import { BarChart3, Banknote, CalendarClock, CircleDollarSign, FileText, Globe2, HandCoins, Landmark, LineChart, Receipt, Scale, Users, type LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/tms/status";
import { tms } from "@/lib/tms/store";
import { addMonths, loadRates, monthEnd, monthStart, parseParams, todayIso, type Params, type Rates, type ReportOut, type SP } from "./core";
import { activitate, profitabilitate, tari, utilizatori, type Ctx } from "./reports-orders";
import { cashFlow, cheltuieli, dePlatit, deIncasat, facturiEmise, facturiIntarziate, incasari, solduri } from "./reports-finance";

export type FilterKey = "period" | "cur" | "client" | "carrier" | "tt" | "dt" | "vat" | "user";
export type ReportDef = {
  key: string;
  title: string;
  subtitle: string;
  group: "comenzi" | "financiar";
  icon: LucideIcon;
  tone: Tone;
  filters: FilterKey[];
  defaultPeriod?: (today: string) => { from: string; to: string };
  needsRates?: boolean;
  build: (ctx: Ctx) => Promise<ReportOut>;
};

export const REPORT_GROUPS: { key: ReportDef["group"]; label: string; text: string }[] = [
  { key: "comenzi", label: "Comenzi și activitate", text: "Cursele efectuate, profitul și destinațiile." },
  { key: "financiar", label: "Financiar", text: "Facturi, scadențe, încasări, plăți și cheltuieli." },
];

export const REPORTS: ReportDef[] = [
  { key: "activitate", title: "Activitate generală", subtitle: "Comenzi pe status, comparație cu anul trecut, venituri, costuri și marjă pe client și transportator.", group: "comenzi", icon: BarChart3, tone: "blue", filters: ["period", "client", "carrier", "tt", "dt", "vat", "cur"], needsRates: true, build: activitate },
  { key: "utilizatori", title: "Activitate utilizatori", subtitle: "Performanța fiecărui dispecer: curse, venit, cost, profit.", group: "comenzi", icon: Users, tone: "violet", filters: ["period", "user", "tt", "dt", "vat", "cur"], needsRates: true, build: utilizatori },
  { key: "profitabilitate", title: "Profitabilitate", subtitle: "Marja pe lună și pe client.", group: "comenzi", icon: LineChart, tone: "green", filters: ["period", "client", "tt", "dt", "vat", "cur"], defaultPeriod: (t) => ({ from: `${t.slice(0, 4)}-01-01`, to: monthEnd(t) }), needsRates: true, build: profitabilitate },
  { key: "tari", title: "Țări frecventate", subtitle: "Încărcări și descărcări pe țări.", group: "comenzi", icon: Globe2, tone: "teal", filters: ["period", "client", "carrier", "tt", "dt"], build: tari },
  { key: "solduri", title: "Sold parteneri", subtitle: "Sume neachitate pe clienți, transportatori și furnizori, cu restanțe și zile medii de întârziere.", group: "financiar", icon: Scale, tone: "blue", filters: [], build: solduri },
  { key: "facturi-emise", title: "Facturi emise", subtitle: "Totaluri pe monedă, încasat / neîncasat, TVA de plată și top clienți.", group: "financiar", icon: FileText, tone: "teal", filters: ["period"], build: facturiEmise },
  { key: "facturi-intarziate", title: "Facturi întârziate", subtitle: "Facturi emise și primite cu scadența depășită, cu zile de întârziere.", group: "financiar", icon: CalendarClock, tone: "red", filters: [], build: facturiIntarziate },
  { key: "de-incasat", title: "Facturi de încasat", subtitle: "Facturile clienților grupate după scadență.", group: "financiar", icon: HandCoins, tone: "green", filters: [], build: deIncasat },
  { key: "de-platit", title: "Facturi de plătit", subtitle: "Facturile transportatorilor și furnizorilor grupate după scadență.", group: "financiar", icon: Receipt, tone: "amber", filters: [], build: dePlatit },
  { key: "incasari", title: "Încasări și plăți", subtitle: "Încasări clienți, plăți transportatori și plăți furnizori.", group: "financiar", icon: Banknote, tone: "green", filters: ["period"], build: incasari },
  { key: "cash-flow", title: "Cash flow", subtitle: "Curent (încasări și plăți efective) și previzionat (după scadențe, 8 săptămâni).", group: "financiar", icon: Landmark, tone: "violet", filters: ["period"], defaultPeriod: (t) => ({ from: monthStart(`${addMonths(t.slice(0, 7), -2)}-01`), to: monthEnd(t) }), build: cashFlow },
  { key: "cheltuieli", title: "Cheltuieli", subtitle: "Pe categorie, pe vehicul, directe și indirecte.", group: "financiar", icon: CircleDollarSign, tone: "amber", filters: ["period"], build: cheltuieli },
];

export const findReport = (key: string) => REPORTS.find((r) => r.key === key);

/** Runs a report for the current request (admin session required). */
export async function runReport(def: ReportDef, sp: SP): Promise<{ p: Params; out: ReportOut; today: string }> {
  const { store } = await tms();
  const today = todayIso();
  const p = parseParams(sp, def.defaultPeriod?.(today));
  const rates: Rates = def.needsRates ? await loadRates() : {};
  const out = await def.build({ store, p, today, rates });
  return { p, out, today };
}
