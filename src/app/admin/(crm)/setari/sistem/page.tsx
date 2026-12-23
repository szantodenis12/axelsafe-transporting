import type { Metadata } from "next";
import { Badge, DescList, Notice, PageHeader, Panel, StatRow } from "@/components/admin/kit";
import { bnrHistory } from "@/lib/tms/fx";
import { fmtDate } from "@/lib/tms/format";
import { tms } from "@/lib/tms/store";
import type { TmsKind } from "@/lib/tms/types";
import { SetariTabs } from "../SetariTabs";
import { AlertTasksCard } from "./AlertTasksCard";
import { GpsAutoStatusCard } from "./GpsAutoStatusCard";

export const metadata: Metadata = { title: "Stare sistem" };

const KIND_LABEL: Record<TmsKind, string> = {
  route: "Rute",
  quote: "Cotații",
  order: "Comenzi",
  cmr: "CMR",
  invoice: "Facturi clienți",
  carrier_invoice: "Facturi transportatori",
  vendor_invoice: "Facturi furnizori",
  payment: "Încasări / plăți",
  client: "Clienți",
  carrier: "Transportatori",
  vendor: "Furnizori",
  location: "Locații salvate",
  customs: "Puncte vamale",
  vehicle: "Vehicule",
  driver: "Șoferi / angajați",
  expense: "Cheltuieli",
  incident: "Incidente",
  task: "Task-uri",
  calendar: "Evenimente planificator",
  doc: "Documente procedură",
  template: "Șabloane",
  setting: "Setări",
};

async function anafReachable(): Promise<boolean> {
  try {
    const res = await fetch("https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ cui: 1, data: new Date().toISOString().slice(0, 10) }]),
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    return res.status < 500;
  } catch {
    return false;
  }
}

export default async function SistemPage() {
  const { store } = await tms();
  const kinds = Object.keys(KIND_LABEL) as TmsKind[];
  const [counts, migration, anaf, fx] = await Promise.all([
    Promise.all(
      kinds.map(async (k) => {
        try {
          return [k, (await store.list(k, { limit: 1, archived: "all" })).total] as const;
        } catch {
          return [k, null] as const;
        }
      }),
    ),
    store.counters().then(
      (c) => ({ ok: true as const, count: c.length }),
      (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "eroare" }),
    ),
    anafReachable(),
    bnrHistory().catch(() => []),
  ]);
  const total = counts.reduce((s, [, n]) => s + (n ?? 0), 0);
  const isLocal = store.driver === "local";
  const resend = Boolean(process.env.RESEND_API_KEY?.trim());

  return (
    <>
      <PageHeader title="Stare sistem" subtitle="Ce bază de date folosește platforma și ce integrări sunt active." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Stare sistem" }]} />
      <SetariTabs active="sistem" />
      <div className="mb-6">
        {isLocal ? (
          <Notice tone="amber" title="Date demo locale">
            Platforma folosește fișierul local .data/tms.json. Datele nu ajung în baza de date reală și nu sunt vizibile în producție.
          </Notice>
        ) : (
          <Notice tone="green" title="Baza de date reală (Supabase)">Platforma citește și scrie în baza de date de producție.</Notice>
        )}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Bază de date">
          <DescList
            items={[
              { label: "Driver activ", value: <Badge tone={isLocal ? "amber" : "green"}>{isLocal ? "local (date demo)" : "supabase (baza reală)"}</Badge> },
              {
                label: "Migrarea 0003 (TMS)",
                value: migration.ok ? <Badge tone="green">Aplicată ({migration.count} contoare)</Badge> : <Badge tone="red">Neaplicată sau indisponibilă</Badge>,
              },
              { label: "Total înregistrări", value: total },
            ]}
          />
          {!migration.ok ? <p className="mt-3 text-[0.8125rem] text-ink-3">Detalii: {migration.error}. Rulează supabase/migrations/0003_tms.sql.</p> : null}
        </Panel>
        <Panel title="Integrări">
          <StatRow label="ANAF – verificare CUI (API public)" value={<Badge tone={anaf ? "green" : "red"}>{anaf ? "Disponibil" : "Indisponibil"}</Badge>} />
          <StatRow label="BNR – curs valutar" value={fx.length ? <Badge tone="green">Ultimul curs: {fmtDate(fx[0].date)}</Badge> : <Badge tone="red">Indisponibil</Badge>} />
          <StatRow label="E-mail (Resend)" value={<Badge tone={resend ? "green" : "amber"}>{resend ? "Configurat" : "Neconfigurat"}</Badge>} />
          <StatRow label="ANAF SPV (e-Factura, OAuth)" value={<Badge tone="grey">Neconectat</Badge>} />
        </Panel>
        <AlertTasksCard store={store} />
        <GpsAutoStatusCard store={store} />
        <Panel title="Înregistrări pe tipuri" className="lg:col-span-2">
          <div className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
            {counts.map(([k, n]) => (
              <StatRow key={k} label={KIND_LABEL[k]} value={n ?? "—"} />
            ))}
          </div>
        </Panel>
        <Panel title="Ce mai rămâne de configurat" className="lg:col-span-2">
          <ul className="list-disc space-y-1.5 pl-5 text-[0.875rem] text-ink-2">
            {isLocal ? <li>Trecerea pe baza de date reală: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY și eliminarea TMS_DRIVER=local.</li> : null}
            {!migration.ok ? <li>Aplicarea migrării 0003 în Supabase.</li> : null}
            <li>Serii documente: verifică ultimul număr de factură emis în Quick Cargo, înainte de prima factură.</li>
            {!resend ? <li>Trimiterea de e-mailuri: setează RESEND_API_KEY și un expeditor verificat.</li> : null}
            <li>Conectarea la ANAF SPV (OAuth) pentru trimiterea facturilor în e-Factura.</li>
            <li>Datele companiei, conturile bancare, logo și ștampilă în Setări › Companie.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
