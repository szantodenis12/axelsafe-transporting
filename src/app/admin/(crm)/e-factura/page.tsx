import type { Metadata } from "next";
import Link from "next/link";
import { FileCode2, ShieldAlert } from "lucide-react";
import { Badge, DataTable, EmptyState, Kpi, Notice, PageHeader, Panel, StatusBadge, type Column } from "@/components/admin/kit";
import { ActionForm, AutoSubmitSelect } from "@/components/admin/kit/client";
import { fmtDate, fmtMoney } from "@/lib/tms/format";
import { EFACTURA_STATUS, today, type EfacturaStatus, type InvoiceData } from "@/lib/tms/kinds";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { setEfactura } from "../facturi/actions";

export const metadata: Metadata = { title: "ANAF e-Factura" };

const ORDER: EfacturaStatus[] = ["not_validated", "invalid", "sent", "confirmed", "exempt"];
const TONE = { not_validated: "amber", invalid: "red", sent: "blue", confirmed: "green", exempt: "grey" } as const;
const LIMIT = 100;

/** Zile lucrătoare (luni–vineri) între două date; sărbătorile legale nu sunt luate în calcul. */
function workingDaysSince(from: string, to: string) {
  let n = 0;
  const d = new Date(`${from}T12:00:00Z`);
  const end = new Date(`${to}T12:00:00Z`);
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

export default async function EfacturaPage() {
  const { store } = await tms();
  const all = (await store.all<InvoiceData>("invoice"))
    .filter((r) => r.data.docType !== "proforma" && r.status !== "cancelled")
    .sort((a, b) => b.data.issueDate.localeCompare(a.data.issueDate));
  const t = today();
  const groups = ORDER.map((s) => ({ status: s, rows: all.filter((r) => r.data.efactura === s) }));
  const late = groups[0].rows.filter((r) => workingDaysSince(r.data.issueDate, t) > 5).length;

  const columns: Column<TmsRecord<InvoiceData>>[] = [
    { key: "n", label: "Serie / Număr", render: (r) => <Link href={`/admin/facturi/${r.id}`} className="row-link tabular">{r.number}</Link> },
    { key: "p", label: "Partener", render: (r) => r.data.partnerName ?? "—" },
    { key: "d", label: "Emitere", hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.data.issueDate)}</span> },
    {
      key: "age",
      label: "Termen trimitere",
      hideBelow: "lg",
      render: (r) => {
        if (r.data.efactura !== "not_validated") return <span className="muted">—</span>;
        const w = workingDaysSince(r.data.issueDate, t);
        return w > 5 ? <Badge tone="red">Depășit ({w} zile lucr.)</Badge> : <span className="muted">{5 - w} zile lucr. rămase</span>;
      },
    },
    { key: "t", label: "Total", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.data.totals.total, r.data.currency)}</span> },
    { key: "idx", label: "Index ANAF", hideBelow: "lg", render: (r) => <span className="muted tabular">{r.data.efacturaIndex ?? "—"}</span> },
    { key: "xml", label: "XML", render: (r) => <a href={`/admin/facturi/${r.id}/xml`} className="a-btn a-btn-sm"><FileCode2 size={14} /> Descarcă</a> },
    {
      key: "st",
      label: "Schimbă status",
      render: (r) => (
        <ActionForm action={setEfactura} className="contents">
          <input type="hidden" name="id" value={r.id} />
          <AutoSubmitSelect name="efactura" defaultValue={r.data.efactura} className="a-select a-input-sm w-auto min-w-[130px]" aria-label={`Status e-Factura ${r.number}`}>
            {Object.entries(EFACTURA_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </AutoSubmitSelect>
        </ActionForm>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="ANAF e-Factura" subtitle="Starea facturilor către clienți din România în sistemul RO e-Factura. Facturile se transmit în 5 zile lucrătoare de la emitere." crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "ANAF e-Factura" }]} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {groups.map((g) => (
          <Kpi key={g.status} icon={g.status === "invalid" ? ShieldAlert : FileCode2} tone={TONE[g.status]} label={EFACTURA_STATUS[g.status]} value={g.rows.length} hint={g.status === "not_validated" && late ? `${late} cu termenul depășit` : undefined} />
        ))}
      </div>

      <div className="mb-6">
        <Notice tone="amber" title="Trimiterea automată în ANAF SPV nu este conectată încă">
          <p>
            Pentru trimitere automată și descărcarea facturilor primite, platforma are nevoie de autorizarea OAuth ANAF a firmei (se face cu certificatul digital al firmei, în SPV). Se conectează într-un pas următor.
          </p>
          <p className="mt-2">
            Până atunci: descarci XML-ul din coloana „XML”, îl încarci în SPV (sau îl dai contabilului) și apoi schimbi aici statusul în „Trimisă” / „Confirmată”. Nimic nu se trimite singur și nicio factură nu își schimbă statusul fără tine.
          </p>
          <p className="mt-2 font-medium">Ce rămâne de făcut după conectare:</p>
          <ul className="mt-1 list-disc pl-5">
            <li>Trimitere automată a facturilor emise, după N zile de la emitere (setabil).</li>
            <li>Preluarea răspunsului ANAF (index încărcare, validare sau erori) și actualizarea statusului.</li>
            <li>Descărcarea facturilor primite de la transportatori și furnizori și importul lor ca facturi de plătit.</li>
            <li>Asocierea automată a facturilor importate cu comenzile.</li>
          </ul>
        </Notice>
      </div>

      {all.length === 0 ? (
        <Panel>
          <EmptyState icon={FileCode2} title="Nicio factură emisă încă" text="Facturile către clienți apar aici imediat după emitere." action={<Link href="/admin/facturi/noua" className="a-btn a-btn-primary">Adaugă factură</Link>} />
        </Panel>
      ) : (
        groups
          .filter((g) => g.rows.length)
          .map((g) => (
            <Panel key={g.status} title={<span className="inline-flex items-center gap-2"><StatusBadge kind="efactura" status={g.status} /> <span className="text-ink-3">{g.rows.length}</span></span>} flush className="mb-6">
              <DataTable columns={columns} rows={g.rows.slice(0, LIMIT)} rowKey={(r) => r.id} />
              {g.rows.length > LIMIT ? <p className="px-5 py-3 text-[0.8125rem] text-ink-3">Se afișează primele {LIMIT} din {g.rows.length}. Folosește lista de facturi pentru restul.</p> : null}
            </Panel>
          ))
      )}
    </>
  );
}
