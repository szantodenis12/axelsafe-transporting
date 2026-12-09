import type { Metadata } from "next";
import Link from "next/link";
import { Check, Plus, Wand2 } from "lucide-react";
import { Badge, Notice, PageHeader, Panel } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import { TEMPLATE_KEYS, TEMPLATE_LANGS, type TemplateData, type TemplateKey } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import { SetariTabs } from "../SetariTabs";
import { generateDefaultTemplates } from "./actions";

export const metadata: Metadata = { title: "Șabloane e-mail și termeni" };

export default async function SabloanePage() {
  const { store } = await tms();
  const { rows } = await store.list<TemplateData>("template", { limit: 500 });
  const have = new Set(rows.map((r) => `${r.data.key}:${r.data.lang}`));
  const keys = Object.keys(TEMPLATE_KEYS) as TemplateKey[];
  const langs = Object.entries(TEMPLATE_LANGS);
  const missingDefaults = keys.flatMap((k) => (["ro", "en"] as const).filter((l) => !have.has(`${k}:${l}`)));

  return (
    <>
      <PageHeader
        title="Șabloane e-mail și termeni"
        subtitle="Mesajele trimise automat și termenii și condițiile tipărite pe comenzi. Apasă pe o celulă pentru a edita."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Setări" }, { label: "Șabloane" }]}
        actions={
          <ActionButton action={generateDefaultTemplates} className="a-btn a-btn-primary" confirm="Creez șabloanele implicite în română și engleză pentru cele care lipsesc? Cele existente nu se modifică.">
            <Wand2 size={15} aria-hidden /> Generează șabloanele implicite
          </ActionButton>
        }
      />
      <SetariTabs active="sabloane" />
      {missingDefaults.length ? (
        <div className="mb-6">
          <Notice tone="blue" title={`${missingDefaults.length} șabloane lipsesc în română sau engleză`}>
            Folosește „Generează șabloanele implicite” pentru a le crea. Le poți edita apoi oricând.
          </Notice>
        </div>
      ) : null}
      <Panel flush>
        <div className="a-table-wrap">
          <table className="a-table">
            <thead>
              <tr>
                <th>Șablon</th>
                {langs.map(([code, label]) => (
                  <th key={code} className="text-center">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k}>
                  <td>
                    <span className="font-medium text-ink">{TEMPLATE_KEYS[k]}</span>
                    {k.startsWith("terms_") ? <span className="ml-2"><Badge tone="violet">Termeni</Badge></span> : null}
                  </td>
                  {langs.map(([code]) => {
                    const on = have.has(`${k}:${code}`);
                    return (
                      <td key={code} className="text-center">
                        <Link href={`/admin/setari/sabloane/${k}/${code}`} className="a-btn a-btn-sm a-btn-ghost" aria-label={`${on ? "Editează" : "Adaugă"} ${TEMPLATE_KEYS[k]} (${code})`}>
                          {on ? <Check size={15} style={{ color: "var(--tone-green-fg)" }} aria-hidden /> : <Plus size={15} className="text-ink-3" aria-hidden />}
                          <span className="max-sm:sr-only">{on ? "Editează" : "Adaugă"}</span>
                        </Link>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
