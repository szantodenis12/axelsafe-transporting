import { CheckCircle2, FileCode2, PlugZap, RefreshCw, Send, ShieldCheck, TriangleAlert, Unplug } from "lucide-react";
import { Badge, Notice, Panel } from "@/components/admin/kit";
import { ActionButton } from "@/components/admin/kit/client";
import type { ConnectionStatus } from "@/lib/anaf/oauth";
import { fmtDate } from "@/lib/tms/format";
import type { InvoiceData } from "@/lib/tms/kinds";
import { disconnectAnaf, refreshInvoiceStatus, sendInvoice, validateInvoice } from "./actions";

const DAY = 86_400_000;

/** Per-invoice buttons: Validează la ANAF, Trimite în SPV, Verifică status, Descarcă XML. */
export function InvoiceEfacturaButtons({ id, d, showXml = true, readOnly = false }: { id: string; d: Pick<InvoiceData, "efactura">; showXml?: boolean; /** locked invoice + non-owner: no validate / send */ readOnly?: boolean }) {
  const canSend = !readOnly && (d.efactura === "not_validated" || d.efactura === "invalid");
  return (
    <div className="flex flex-wrap gap-1.5">
      {d.efactura !== "exempt" && !readOnly ? (
        <ActionButton action={validateInvoice} fields={{ id }} className="a-btn a-btn-sm" title="Verifică factura la validatorul public ANAF, fără să o trimită">
          <ShieldCheck size={14} /> Validează la ANAF
        </ActionButton>
      ) : null}
      {canSend ? (
        <ActionButton action={sendInvoice} fields={{ id }} className="a-btn a-btn-sm a-btn-primary" confirm="Trimiți factura în SPV? După trimitere nu mai poate fi modificată.">
          <Send size={14} /> Trimite în SPV
        </ActionButton>
      ) : null}
      {d.efactura === "sent" ? (
        <ActionButton action={refreshInvoiceStatus} fields={{ id }} className="a-btn a-btn-sm">
          <RefreshCw size={14} /> Verifică status
        </ActionButton>
      ) : null}
      {showXml ? (
        <a href={`/admin/facturi/${id}/xml`} className="a-btn a-btn-sm">
          <FileCode2 size={14} /> Descarcă XML
        </a>
      ) : null}
    </div>
  );
}

export function EnvBadge({ env }: { env: "test" | "prod" }) {
  return env === "prod" ? <Badge tone="green">PRODUCȚIE</Badge> : <Badge tone="amber">TEST</Badge>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
      <dt className="w-52 shrink-0 text-[0.8125rem] text-ink-3">{label}</dt>
      <dd className="min-w-0 text-[0.875rem] text-ink">{children}</dd>
    </div>
  );
}

export function ConnectionCard({ status, cui, demo }: { status: ConnectionStatus; cui?: string; demo?: boolean }) {
  // eslint-disable-next-line react-hooks/purity -- rendered per request (admin page after tms()), no caching involved
  const now = Date.now();
  const s = status.state;
  const refreshLeftMs = status.refreshExpiresAt ? Date.parse(status.refreshExpiresAt) - now : 0;
  const refreshDays = Math.max(0, Math.ceil(refreshLeftMs / DAY));
  const pct = Math.max(0, Math.min(100, Math.round((refreshLeftMs / (365 * DAY)) * 100)));
  const tone = s === "expired" ? "red" : s === "expiring" ? "amber" : "green";
  const connectLink = (label: string, primary = true) => (
    // a full page load is required: the route handler redirects to ANAF (not a client-side route)
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a href="/admin/e-factura/conectare" className={`a-btn ${primary ? "a-btn-primary" : ""}`}>
      <PlugZap size={15} /> {label}
    </a>
  );

  let title: React.ReactNode = "Conexiune la ANAF SPV";
  let body: React.ReactNode;

  if (s === "not_configured") {
    body = (
      <Notice tone="amber" title="Conexiunea cu ANAF nu este configurată încă">
        <p>Aplicația trebuie înregistrată mai întâi la ANAF (o singură dată, de către dezvoltator), apoi se completează în platformă datele primite: ANAF_CLIENT_ID, ANAF_CLIENT_SECRET și ANAF_REDIRECT_URI. Pașii sunt descriși în documentul <span className="font-medium">docs/anaf-efactura.md</span>.</p>
        <p className="mt-2">Până atunci poți valida facturile la ANAF și poți descărca XML-ul pentru a-l încărca manual în SPV.</p>
      </Notice>
    );
  } else if (s === "not_connected") {
    body = (
      <div className="space-y-3">
        <p className="max-w-[70ch] text-[0.875rem] text-ink-2">
          Se deschide pagina ANAF. Cel care are certificatul digital al firmei îl alege și confirmă. Conexiunea ține 90 de zile și se reînnoiește automat timp de un an; după un an e nevoie din nou de certificat.
        </p>
        <div>{connectLink("Conectează la SPV")}</div>
      </div>
    );
  } else {
    title = (
      <span className="inline-flex flex-wrap items-center gap-2">
        Conexiune la ANAF SPV
        {s === "connected" ? <Badge tone="green"><CheckCircle2 size={12} /> Conectat la SPV{demo ? " (demo)" : ""}</Badge> : null}
        {s === "expiring" ? <Badge tone="amber"><TriangleAlert size={12} /> Conexiunea expiră curând</Badge> : null}
        {s === "expired" ? <Badge tone="red"><TriangleAlert size={12} /> Conexiune expirată</Badge> : null}
      </span>
    );
    body = (
      <div className="space-y-4">
        {s === "expiring" ? <Notice tone="amber" title={`Reînnoirea automată se oprește în ${refreshDays} zile`}>Reconectează-te din timp, cu certificatul digital al firmei, ca trimiterea facturilor să nu se oprească.</Notice> : null}
        {s === "expired" ? <Notice tone="red" title="Conexiunea cu SPV a expirat">Facturile nu se mai pot trimite. Reconectează-te cu certificatul digital al firmei.</Notice> : null}
        <dl className="space-y-2">
          {cui ? <Row label="CUI firmă">{cui}</Row> : null}
          <Row label="Conectat de">{status.connectedBy ?? "—"}{status.connectedAt ? ` pe ${fmtDate(status.connectedAt)}` : ""}</Row>
          <Row label="Acces valabil până la">{status.accessExpiresAt ? fmtDate(status.accessExpiresAt) : "—"} <span className="text-ink-3">(se reînnoiește singur)</span></Row>
          <Row label="Reînnoire automată până la">{status.refreshExpiresAt ? fmtDate(status.refreshExpiresAt) : "—"} <span className="text-ink-3">({refreshDays} zile)</span></Row>
        </dl>
        {s !== "expired" ? (
          <div role="progressbar" aria-label="Timp rămas până la reconectare" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 w-full max-w-md overflow-hidden rounded-full" style={{ background: "var(--tone-grey-bg)" }}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, background: `var(--tone-${tone}-solid)` }} />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {demo ? null : connectLink("Reconectează", s !== "connected")}
          {demo ? null : (
            <ActionButton action={disconnectAnaf} className="a-btn a-btn-danger" confirm="Deconectezi platforma de la SPV? Facturile nu se vor mai putea trimite până la o nouă conectare.">
              <Unplug size={15} /> Deconectează
            </ActionButton>
          )}
        </div>
        {demo ? <p className="text-[0.8125rem] text-ink-3">În demo nu se trimite nimic la ANAF.</p> : null}
      </div>
    );
  }

  return (
    <Panel title={title} actions={<EnvBadge env={status.env} />} className="mb-6">
      {body}
    </Panel>
  );
}

