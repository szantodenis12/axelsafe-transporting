import type { Metadata } from "next";
import Link from "next/link";
import { ListOrdered, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, DataTable, EmptyState, Notice, PageHeader, Panel, type Column } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { SERIES_DOC_LABEL, TRANSPORT_TYPES, type TransportType } from "@/lib/tms/kinds";
import { counterKey, getSeries, type SeriesDef } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import type { Counter } from "@/lib/tms/types";
import { SetariTabs } from "../SetariTabs";
import { deleteSeries } from "./actions";
import { SeriesForm } from "./SeriesForm";

export const metadata: Metadata = { title: "Serii documente" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const fmt = (s: SeriesDef, c?: Counter) => {
  const v = c?.nextValue ?? 1;
  const pad = c?.pad ?? 0;
  return `${c?.prefix ?? `${s.name}-`}${pad > 0 ? String(v).padStart(pad, "0") : v}`;
};

export default async function SeriiPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { store } = await tms();
  const [list, counters] = await Promise.all([getSeries(store), store.counters().catch(() => [] as Counter[])]);
  const byKey = new Map(counters.map((c) => [c.series, c]));
  const sorted = [...list].sort((a, b) => a.doc.localeCompare(b.doc) || a.name.localeCompare(b.name));

  const edit = one(sp.edit);
  const adding = one(sp.nou) === "1";
  const editing = edit ? list.find((s) => counterKey(s.doc, s.name) === edit) : undefined;

  const columns: Column<SeriesDef>[] = [
    { key: "name", label: "Serie", render: (s) => <span className="font-mono font-medium text-ink">{s.name}</span> },
    { key: "doc", label: "Tip document", render: (s) => SERIES_DOC_LABEL[s.doc] },
    { key: "tt", label: "Tip transport", hideBelow: "md", render: (s) => <span className="muted">{s.doc === "order" && s.transportType ? (TRANSPORT_TYPES[s.transportType as TransportType] ?? s.transportType) : "—"}</span> },
    { key: "def", label: "Implicită", render: (s) => (s.isDefault ? <Badge tone="green">Da</Badge> : <span className="text-ink-3">—</span>) },
    { key: "next", label: "Următorul număr", render: (s) => <span className="tabular">{fmt(s, byKey.get(counterKey(s.doc, s.name)))}</span> },
    {
      key: "act",
      label: "",
      className: "text-right",
      render: (s) => (
        <span className="inline-flex items-center gap-1">
          <Link href={`/admin/setari/serii?edit=${encodeURIComponent(counterKey(s.doc, s.name))}`} className="a-btn a-btn-sm" aria-label={`Modifică seria ${s.name}`}>
            <Pencil size={14} /> Modifică
          </Link>
          <ActionButton action={deleteSeries} fields={{ key: counterKey(s.doc, s.name) }} confirm={`Ștergi seria ${s.name}? Documentele deja emise nu se modifică.`} className="a-btn a-btn-sm a-btn-ghost a-btn-icon" title="Șterge seria">
            <Trash2 size={14} aria-label="Șterge seria" />
          </ActionButton>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Serii documente"
        subtitle="Seriile și numerotarea comenzilor, facturilor, chitanțelor și a celorlalte documente."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Serii documente" }]}
        actions={
          <Link href="/admin/setari/serii?nou=1" className="a-btn a-btn-primary">
            <Plus size={15} /> Adaugă serie
          </Link>
        }
      />
      <SetariTabs active="serii" />
      <div className="mb-6">
        <Notice tone="amber" title="Atenție la facturi">
          Pentru facturi, numerotarea trebuie să continue fără goluri de unde ați rămas în Quick Cargo. Verifică ultimul număr emis înainte de prima factură.
        </Notice>
      </div>

      {adding || editing ? (
        <div className="mb-6">
          <SeriesForm
            key={edit || "nou"}
            value={
              editing
                ? {
                    orig: counterKey(editing.doc, editing.name),
                    name: editing.name,
                    doc: editing.doc,
                    transportType: editing.transportType,
                    isDefault: Boolean(editing.isDefault),
                    nextValue: byKey.get(counterKey(editing.doc, editing.name))?.nextValue ?? 1,
                    pad: byKey.get(counterKey(editing.doc, editing.name))?.pad ?? 0,
                  }
                : { name: "", doc: "order", isDefault: false, nextValue: 1, pad: 0 }
            }
          />
        </div>
      ) : null}

      <Panel flush>
        <DataTable columns={columns} rows={sorted} rowKey={(s) => counterKey(s.doc, s.name)} empty={<EmptyState icon={ListOrdered} title="Nicio serie definită" text="Adaugă prima serie de documente." />} />
      </Panel>
    </>
  );
}
