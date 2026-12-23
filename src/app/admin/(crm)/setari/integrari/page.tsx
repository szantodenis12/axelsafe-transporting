import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ClaudeLogo } from "@/components/admin/ClaudeLogo";
import { Notice, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton, CopyText } from "@/components/admin/kit/client";
import { isAdminDemo } from "@/lib/admin/demo";
import { fmtDateTime } from "@/lib/tms/format";
import { getSetting } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import { CLAUDE_SETTING_KEY, originOf } from "@/lib/mcp/oauth";
import { SetariTabs } from "../SetariTabs";
import { disconnectClaude } from "./actions";

export const metadata: Metadata = { title: "Integrări" };

const ADD_CONNECTOR = "https://claude.ai/settings/connectors?modal=add-custom-connector";

const TOOLS: { name: string; text: string; write?: boolean }[] = [
  { name: "cauta", text: "Căutare globală în comenzi, facturi, parteneri, flotă." },
  { name: "lista_comenzi", text: "Comenzi filtrate după status, client, număr auto, perioadă." },
  { name: "detalii_comanda", text: "Toate detaliile unei comenzi (rută, prețuri, marjă, documente, istoric)." },
  { name: "lista_facturi", text: "Facturi clienți / transportatori / furnizori, neplătite sau scadente." },
  { name: "detalii_factura", text: "Linii, totaluri și plăți pentru o factură." },
  { name: "alerte", text: "Centrul de alerte: scadențe, curse, expirări flotă." },
  { name: "curse_active", text: "Curse în desfășurare cu poziție și ETA." },
  { name: "flota", text: "Vehicule, șoferi și expirări (ITP, RCA …)." },
  { name: "parteneri", text: "Clienți, transportatori, furnizori." },
  { name: "rapoarte_sumar", text: "KPI pentru o perioadă: comenzi, marjă, de încasat / de plătit." },
  { name: "curs_bnr", text: "Cursul valutar BNR." },
  { name: "creeaza_task", text: "Adaugă un task (opțional legat de o înregistrare).", write: true },
  { name: "adauga_nota", text: "Adaugă o notă în istoricul unei înregistrări.", write: true },
  { name: "schimba_status_comanda", text: "Schimbă statusul unei comenzi (respectă blocarea).", write: true },
  { name: "creeaza_cotatie", text: "Creează o cotație din date structurate.", write: true },
];

export default async function IntegrariPage() {
  const { store, user } = await tms();
  if (user.role !== "admin") redirect("/admin/setari");
  const origin = originOf({ headers: await headers() });
  const connectorUrl = `${origin}/api/mcp`;
  const demo = isAdminDemo();
  const state = await getSetting<{ generation: number; revokedAt?: string; revokedBy?: string }>(store, CLAUDE_SETTING_KEY, { generation: 0 });

  return (
    <>
      <PageHeader title="Setări" subtitle="Conectează platforma cu serviciile pe care le folosești." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Integrări" }]} />
      <SetariTabs active="integrari" />

      <Panel
        title={
          <span className="inline-flex items-center gap-2.5">
            <ClaudeLogo size={22} /> Claude
          </span>
        }
        subtitle="Lucrează cu platforma direct din Claude (claude.ai, aplicația desktop sau mobil)."
      >
        <div className="flex flex-col gap-6">
          <p className="text-[0.9375rem] text-ink-2">
            Cere-i lui Claude să caute o comandă, să-ți spună ce facturi sunt scadente, să verifice flota sau să creeze un task sau o cotație. Folosește propriul tău cont Claude. Accesul este pe utilizator, cu consimțământ la conectare, respectă rolul și blocările din platformă, iar toate modificările apar în istoric ca „nume (via Claude)”.
          </p>

          {demo ? (
            <Notice tone="amber" title="Mod demo">
              Conectorul funcționează doar pentru citire, iar deconectarea sesiunilor este dezactivată.
            </Notice>
          ) : null}

          <div className="flex flex-col gap-2">
            <label htmlFor="connector-url" className="a-label">
              Adresa conectorului
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input id="connector-url" readOnly value={connectorUrl} className="a-input min-w-0 flex-1 font-mono" />
              <CopyText text={connectorUrl} />
              <a href={ADD_CONNECTOR} target="_blank" rel="noopener noreferrer" className="a-btn a-btn-primary">
                <ClaudeLogo size={16} /> Conectează cu Claude
              </a>
            </div>
          </div>

          <ol className="flex list-decimal flex-col gap-2 pl-5 text-[0.9375rem] text-ink-2">
            <li>
              În Claude: <strong className="text-ink">Setări → Conectori → Adaugă conector personalizat</strong> (butonul de mai sus deschide pagina). Lipește adresa de mai sus și scrie numele <strong className="text-ink">AXEL SAFE</strong>.
            </li>
            <li>
              Apasă <strong className="text-ink">Conectează</strong>. Se deschide platforma AXEL SAFE.
            </li>
            <li>
              Autentifică-te cu contul tău și apasă <strong className="text-ink">Permite</strong>. Apoi poți activa conectorul „AXEL SAFE” în conversații.
            </li>
          </ol>

          <div>
            <h3 className="a-h2 mb-2">Ce poate face Claude</h3>
            <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-[0.875rem] sm:grid-cols-2">
              {TOOLS.map((t) => (
                <li key={t.name} className="flex gap-2 text-ink-2">
                  <code className="h-fit shrink-0 rounded bg-[var(--a-hover)] px-1.5 py-0.5 text-[0.75rem] text-ink">{t.name}</code>
                  <span>
                    {t.text}
                    {t.write ? <span className="ml-1 text-ink-3">(modifică date)</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[0.8125rem] text-ink-3">Utilizatorii de contabilitate văd doar partea financiară. Prin Claude nu se șterg date și nu se emit facturi.</p>
          </div>

          <div className="flex flex-col gap-2 border-t border-line pt-5">
            <h3 className="a-h2">Deconectare</h3>
            <p className="text-[0.875rem] text-ink-2">Oprește accesul tuturor sesiunilor Claude (toți utilizatorii); fiecare va trebui să se conecteze din nou. Un singur utilizator poate fi oprit și dezactivându-i contul în Utilizatori.</p>
            <div className="flex flex-wrap items-center gap-3">
              {demo ? (
                <button type="button" className="a-btn a-btn-danger" disabled>
                  Deconectează toate sesiunile Claude
                </button>
              ) : (
                <ActionButton action={disconnectClaude} className="a-btn a-btn-danger" confirm="Deconectezi toate sesiunile Claude? Fiecare utilizator va trebui să se conecteze din nou.">
                  Deconectează toate sesiunile Claude
                </ActionButton>
              )}
              {state.revokedAt ? (
                <span className="text-[0.8125rem] text-ink-3">
                  Ultima deconectare: {fmtDateTime(state.revokedAt)}
                  {state.revokedBy ? ` · ${state.revokedBy}` : ""}
                </span>
              ) : null}
            </div>
          </div>
        </div>
      </Panel>
    </>
  );
}
