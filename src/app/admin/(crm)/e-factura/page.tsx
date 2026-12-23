import type { Metadata } from "next";
import Link from "next/link";
import { FileCode2, Inbox, RefreshCw, Send, ShieldAlert } from "lucide-react";
import { Badge, DataTable, EmptyState, Kpi, Notice, PageHeader, Panel, StatusBadge, type Column } from "@/components/admin/kit";
import { ActionButton, ActionForm, AutoSubmitSelect, Toast } from "@/components/admin/kit/client";
import { isAdminDemo } from "@/lib/admin/demo";
import { connectionStatus, demoConnection } from "@/lib/anaf/oauth";
import { getReceived, type UnmatchedReceived } from "@/lib/anaf/service";
import { fmtAgo, fmtDate, fmtMoney } from "@/lib/tms/format";
import { EFACTURA_STATUS, today, type EfacturaStatus, type InvoiceData } from "@/lib/tms/kinds";
import { getCompany } from "@/lib/tms/settings";
import { tms } from "@/lib/tms/store";
import type { TmsRecord } from "@/lib/tms/types";
import { setEfactura } from "../facturi/actions";
import { createReceivedInvoice, dismissReceivedInvoice, sendPending, syncReceived } from "./actions";
import { ConnectionCard, InvoiceEfacturaButtons } from "./panel";
import { isLocked } from "@/lib/tms/lock";

export const metadata: Metadata = { title: "ANAF e-Factura" };

const ORDER: EfacturaStatus[] = ["not_validated", "invalid", "sent", "confirmed", "exempt"];
const TONE = { not_validated: "amber", invalid: "red", sent: "blue", confirmed: "green", exempt: "grey" } as const;
const LIMIT = 100;
const SOFT_DAYS = 3;
const LEGAL_DAYS = 5;

const REASONS: Record<string, string> = {
  denied: "Autorizarea a fost refuzată în pagina ANAF.",
  state: "Cererea de conectare a expirat sau nu a pornit de aici. Încearcă din nou.",
  refused: "ANAF a refuzat autorizarea. Încearcă din nou.",
  no_code: "ANAF nu a trimis codul de autorizare.",
  not_configured: "Conexiunea cu ANAF nu este configurată.",
  no_store: "Baza de date nu este configurată.",
  failed: "Conectarea nu a reușit. Încearcă din nou în câteva minute.",
};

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

export default async function EfacturaPage({ searchParams }: { searchParams: Promise<{ anaf?: string; reason?: string }> }) {
  const sp = await searchParams;
  const { store, user } = await tms();
  const demo = isAdminDemo();
  const canAct = user.role !== "dispatcher";
  const [company, realStatus, received] = await Promise.all([getCompany(store), demo ? Promise.resolve(null) : connectionStatus(store), getReceived(store)]);
  const status = demo ? demoConnection() : (realStatus ?? demoConnection());
  const cui = company.vatNumber;

  const all = (await store.all<InvoiceData>("invoice"))
    .filter((r) => r.data.docType !== "proforma" && r.status !== "cancelled")
    .sort((a, b) => b.data.issueDate.localeCompare(a.data.issueDate));
  const t = today();
  const groups = ORDER.map((s) => ({ status: s, rows: all.filter((r) => r.data.efactura === s) }));
  const pending = groups[0].rows;
  const overLegal = pending.filter((r) => workingDaysSince(r.data.issueDate, t) > LEGAL_DAYS).length;
  const overSoft = pending.filter((r) => workingDaysSince(r.data.issueDate, t) > SOFT_DAYS).length;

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
        if (w > LEGAL_DAYS) return <Badge tone="red">Depășit ({w} zile lucr.)</Badge>;
        if (w > SOFT_DAYS) return <Badge tone="amber">Trimite acum ({LEGAL_DAYS - w} zile lucr. rămase)</Badge>;
        return <span className="muted">{LEGAL_DAYS - w} zile lucr. rămase</span>;
      },
    },
    { key: "t", label: "Total", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.data.totals.total, r.data.currency)}</span> },
    {
      key: "info",
      label: "Detalii ANAF",
      hideBelow: "lg",
      render: (r) => {
        const errs = r.data.efacturaErrors?.length ? r.data.efacturaErrors : r.data.efacturaValidation && !r.data.efacturaValidation.ok ? r.data.efacturaValidation.messages : [];
        if (errs.length) return <span className="line-clamp-2 max-w-[28ch] text-[0.8125rem]" style={{ color: "var(--tone-red-fg)" }} title={errs.join("\n")}>{errs[0]}</span>;
        if (r.data.efacturaIndex) return <span className="muted tabular">index {r.data.efacturaIndex}</span>;
        if (r.data.efacturaValidation?.ok) return <span className="text-[0.8125rem]" style={{ color: "var(--tone-green-fg)" }}>Validă la ANAF</span>;
        return <span className="muted">—</span>;
      },
    },
    { key: "act", label: "Acțiuni", render: (r) => (canAct ? <InvoiceEfacturaButtons id={r.id} d={r.data} readOnly={!user.isOwner && isLocked("invoice", r)} /> : <a href={`/admin/facturi/${r.id}/xml`} className="a-btn a-btn-sm"><FileCode2 size={14} /> Descarcă XML</a>) },
    {
      key: "st",
      label: "Schimbă status",
      hideBelow: "xl",
      render: (r) => !user.isOwner && isLocked("invoice", r) ? <span className="muted">Blocat</span> : (
        <ActionForm action={setEfactura} className="contents">
          <input type="hidden" name="id" value={r.id} />
          <AutoSubmitSelect name="efactura" defaultValue={r.data.efactura} className="a-select a-input-sm w-auto min-w-[130px]" aria-label={`Status e-Factura ${r.number}`}>
            {Object.entries(EFACTURA_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </AutoSubmitSelect>
        </ActionForm>
      ),
    },
  ];

  const receivedCols: Column<UnmatchedReceived>[] = [
    { key: "s", label: "Furnizor", render: (r) => <div><p className="font-medium text-ink">{r.parsed.supplierName || "—"}</p><p className="text-[0.8125rem] text-ink-3">CUI {r.parsed.supplierCui || "—"}</p></div> },
    { key: "n", label: "Factură", render: (r) => <span className="tabular">{r.parsed.number}</span> },
    { key: "d", label: "Emitere", hideBelow: "md", render: (r) => <span className="tabular whitespace-nowrap">{fmtDate(r.parsed.issueDate)}</span> },
    { key: "t", label: "Total", num: true, render: (r) => <span className="tabular whitespace-nowrap">{fmtMoney(r.parsed.totals.total, r.parsed.currency)}</span> },
    {
      key: "a",
      label: "Adaugă ca",
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <ActionButton action={createReceivedInvoice} fields={{ messageId: r.id, as: "carrier" }} className="a-btn a-btn-sm a-btn-primary">Factură transportator</ActionButton>
          <ActionButton action={createReceivedInvoice} fields={{ messageId: r.id, as: "vendor" }} className="a-btn a-btn-sm">Factură furnizor</ActionButton>
          <ActionButton action={dismissReceivedInvoice} fields={{ messageId: r.id }} className="a-btn a-btn-sm a-btn-ghost" confirm="Scoți factura din listă? Rămâne în SPV.">Ignoră</ActionButton>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="ANAF e-Factura"
        subtitle="Facturile către clienții din România se trimit în SPV direct de aici. Termenul legal este de 5 zile lucrătoare de la emitere."
        crumbs={[{ href: "/admin", label: "Panou control" }, { label: "Contabilitate" }, { label: "ANAF e-Factura" }]}
        actions={
          canAct && pending.length ? (
            <ActionButton action={sendPending} className="a-btn a-btn-primary" confirm={`Trimiți în SPV toate cele ${pending.length} facturi netrimise (cele mai vechi primele, maximum 20 odată)?`}>
              <Send size={15} /> Trimite toate facturile netrimise
            </ActionButton>
          ) : null
        }
      />

      {sp.anaf === "connected" ? <Toast text="Conectat la SPV. Facturile se pot trimite acum." /> : null}
      {sp.anaf === "error" ? (
        <div className="mb-4">
          <Notice tone="red" title="Conectarea la SPV nu a reușit">{REASONS[sp.reason ?? ""] ?? REASONS.failed}</Notice>
        </div>
      ) : null}
      {sp.anaf === "not_configured" ? (
        <div className="mb-4"><Notice tone="amber" title="Conexiunea cu ANAF nu este configurată">Aplicația nu a fost încă înregistrată la ANAF.</Notice></div>
      ) : null}
      {sp.anaf === "demo" ? <div className="mb-4"><Notice tone="blue" title="Mod demo">În demo nu se trimite nimic la ANAF.</Notice></div> : null}

      <ConnectionCard status={status} cui={cui} demo={demo} />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {groups.map((g) => (
          <Kpi key={g.status} icon={g.status === "invalid" ? ShieldAlert : FileCode2} tone={TONE[g.status]} label={EFACTURA_STATUS[g.status]} value={g.rows.length} hint={g.status === "not_validated" && overLegal ? `${overLegal} cu termenul depășit` : undefined} />
        ))}
      </div>

      {overSoft ? (
        <div className="mb-6">
          <Notice tone={overLegal ? "red" : "amber"} title={overLegal ? `${overLegal} facturi au depășit termenul legal de ${LEGAL_DAYS} zile lucrătoare` : `${overSoft} facturi sunt emise de mai mult de ${SOFT_DAYS} zile lucrătoare și nu au fost trimise`}>
            Trimite-le în SPV cât mai repede: termenul legal este de {LEGAL_DAYS} zile lucrătoare de la emitere (confirmă cu contabilul).
          </Notice>
        </div>
      ) : null}

      {all.length === 0 ? (
        <Panel className="mb-6">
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

      <Panel
        title="Facturi primite din SPV"
        subtitle={received.lastSyncAt ? `Ultima sincronizare: ${fmtAgo(received.lastSyncAt)}${received.lastSummary ? ` · ${received.lastSummary}` : ""}` : "Încă nu s-a făcut nicio sincronizare."}
        actions={
          canAct ? (
            <ActionButton action={syncReceived} className="a-btn">
              <RefreshCw size={15} /> Sincronizează acum
            </ActionButton>
          ) : null
        }
        flush={received.items.length > 0}
        className="mb-6"
      >
        {received.items.length ? (
          <>
            <p className="px-5 pt-4 text-[0.875rem] text-ink-2">Aceste facturi au venit prin SPV de la furnizori care nu sunt încă în platformă. Alege cum se adaugă (furnizorul se creează automat).</p>
            <DataTable columns={receivedCols} rows={received.items} rowKey={(r) => r.id} />
          </>
        ) : (
          <EmptyState icon={Inbox} title="Nicio factură de asociat" text="Facturile primite de la transportatori și furnizori cunoscuți se adaugă singure, la sincronizarea zilnică (sau când apeși „Sincronizează acum”). Cele de la furnizori necunoscuți apar aici." />
        )}
      </Panel>
    </>
  );
}
