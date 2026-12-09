import type { Metadata } from "next";
import { Download, FileCode2 } from "lucide-react";
import { Notice, PageHeader, Panel } from "@/components/admin/kit";
import { tms } from "@/lib/tms/store";
import { monthEnd, monthStart, todayIso } from "../rapoarte/_lib/core";
import { ImportForm } from "./ImportForm";

export const metadata: Metadata = { title: "Import / Export" };

export default async function ImportExportPage() {
  await tms();
  const t = todayIso();
  const from = monthStart(t);
  const to = monthEnd(t);
  return (
    <>
      <PageHeader title="Import / Export" subtitle="Exportă datele în CSV, pregătește facturile pentru contabilitate (Saga) sau importă clienți și transportatori dintr-un fișier." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Import / Export" }]} />

      <Panel title="Export CSV" subtitle="Fișiere UTF-8 cu separator „;”, se deschid direct în Excel." className="mb-6">
        <form method="get" className="space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="a-field-label !mb-0">De la</span>
              <input type="date" name="from" defaultValue={from} className="a-input a-input-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="a-field-label !mb-0">Până la</span>
              <input type="date" name="to" defaultValue={to} className="a-input a-input-sm" />
            </label>
            <p className="pb-2 text-[0.8125rem] text-ink-3">Perioada se aplică la comenzi, facturi și încasări / plăți.</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["clienti", "Clienți"],
              ["transportatori", "Transportatori"],
              ["comenzi", "Comenzi"],
              ["facturi", "Facturi"],
              ["incasari", "Încasări și plăți"],
            ].map(([k, label]) => (
              <button key={k} type="submit" formAction={`/admin/import-export/export/${k}`} className="a-btn justify-center">
                <Download size={15} aria-hidden /> {label}
              </button>
            ))}
          </div>
        </form>
      </Panel>

      <Panel title="Export Saga (XML)" subtitle="Facturile emise în perioadă, într-un fișier XML pentru importul în Saga." className="mb-6">
        <div className="space-y-4">
          <Notice tone="amber" title="De verificat cu contabilul">
            Structura fișierului (Antet / Detalii / Linie) este una rezonabilă, dar nu a fost validată în Saga. Încearcă un import de test și confirmă cu contabilul câmpurile, formatul datelor (zz.ll.aaaa) și codurile TVA înainte de a-l folosi la închiderea lunii. Proformele și facturile anulate nu sunt incluse.
          </Notice>
          <form method="get" action="/admin/import-export/saga" className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              <span className="a-field-label !mb-0">De la</span>
              <input type="date" name="from" defaultValue={from} className="a-input a-input-sm" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="a-field-label !mb-0">Până la</span>
              <input type="date" name="to" defaultValue={to} className="a-input a-input-sm" />
            </label>
            <button type="submit" className="a-btn a-btn-primary a-btn-sm">
              <FileCode2 size={15} aria-hidden /> Descarcă facturile Saga (.xml)
            </button>
          </form>
        </div>
      </Panel>

      <Panel title="Import CSV" subtitle="Clienți și transportatori. Verifici previzualizarea înainte de import.">
        <ImportForm />
      </Panel>
    </>
  );
}
