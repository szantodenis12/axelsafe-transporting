import Link from "next/link";
import type { ReactNode } from "react";
import { Ban, FileText, Lock, ShieldCheck, Star, Trash2, Upload } from "lucide-react";
import { Badge, DescList, Field, Notice, Panel, SelectOptions } from "@/components/admin/kit";
import { ActionButton, ActionForm, FieldError, SubmitButton } from "@/components/admin/kit/client";
import { fmtDate, fmtDateTime } from "@/lib/tms/format";
import { COUNTRIES, PAYMENT_TERMS_MODE, type Address, type PartnerBase } from "@/lib/tms/kinds";
import { archivePartner, blockPartner, removePartnerFile, uploadPartnerFile } from "./partner-actions";

export const fileHref = (path: string) => `/admin/fisiere?path=${encodeURIComponent(path)}`;

export function RatingStars({ rating }: { rating?: number }) {
  if (!rating) return <span className="text-ink-3">—</span>;
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap" role="img" aria-label={`Rating ${rating} din 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={13} aria-hidden strokeWidth={1.6} className={n <= rating ? "text-[var(--tone-amber-solid)]" : "text-ink-3 opacity-50"} fill={n <= rating ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

export function addressLine(a?: Address) {
  if (!a) return "";
  const country = a.country ? COUNTRIES[a.country] ?? a.country : "";
  return [a.address, [a.postalCode, a.city].filter(Boolean).join(" "), a.county, country].filter(Boolean).join(", ");
}

export const firstPhone = (d: PartnerBase) => d.contacts.map((c) => c.phone || c.mobile).find(Boolean);
export const firstEmail = (d: PartnerBase) => d.contacts.map((c) => c.email).find(Boolean);

export function BlockedBadge({ d }: { d: PartnerBase }) {
  return d.blocked ? (
    <Badge tone="red">
      <Ban size={12} aria-hidden /> Blocat
    </Badge>
  ) : null;
}

/** Informații tab body: identity, payment, contacts, banks (kind specific rows via `extra`). */
export function PartnerInfo({ d, extra }: { d: PartnerBase; extra?: { label: ReactNode; value?: ReactNode; wide?: boolean }[] }) {
  const sameCorr = !d.correspondence || Object.keys(d.correspondence).length === 0;
  return (
    <div className="space-y-6">
      {d.blocked ? (
        <Notice tone="red" title="Partener blocat">
          {d.blockedReason || "Fără motiv specificat."}
        </Notice>
      ) : null}
      {d.anaf?.inactive ? (
        <Notice tone="amber" title="Contribuabil inactiv la ultima verificare">
          {d.anaf.note ?? "Verifică situația la ANAF înainte de a lucra cu acest partener."}
        </Notice>
      ) : null}
      <Panel title="Date generale">
        <DescList
          items={[
            { label: "Denumire", value: d.name },
            { label: "CUI / CIF", value: d.vatNumber },
            { label: "Nr. Reg. Com.", value: d.regNumber },
            { label: "Plătitor TVA", value: d.vatPayer ? "Da" : "Nu" },
            { label: "Rating", value: d.rating ? <RatingStars rating={d.rating} /> : undefined },
            { label: "Sursă", value: d.source },
            { label: "Adresă sediu", value: addressLine(d.address), wide: true },
            { label: "Adresă corespondență", value: sameCorr ? "La fel ca sediul" : addressLine(d.correspondence), wide: true },
            ...(d.anaf ? [{ label: "Ultima verificare ANAF / VIES", value: fmtDateTime(d.anaf.checkedAt) }] : []),
            { label: "Observații", value: d.notes ? <span className="whitespace-pre-wrap">{d.notes}</span> : undefined, wide: true },
          ]}
        />
      </Panel>
      <Panel title="Condiții de plată">
        <DescList
          items={[
            { label: "Termen de plată", value: d.paymentTermDays != null ? `${d.paymentTermDays} zile` : undefined },
            { label: "Termen calculat", value: d.paymentMode ? PAYMENT_TERMS_MODE[d.paymentMode] : undefined },
            { label: "TVA", value: d.vatRate != null ? `${d.vatRate}%` : undefined },
            { label: "Monedă", value: d.currency },
            { label: "Nr. contract", value: d.contractNumber },
            { label: "Contract valabil până la", value: d.contractExpiry ? fmtDate(d.contractExpiry) : undefined },
            ...(extra ?? []),
          ]}
        />
      </Panel>
      <Panel title="Persoane de contact">
        {d.contacts.length ? (
          <ul className="divide-y divide-line">
            {d.contacts.map((c, i) => (
              <li key={i} className="grid gap-x-6 gap-y-1 py-3 text-[0.875rem] first:pt-0 last:pb-0 sm:grid-cols-2 lg:grid-cols-4">
                <p className="font-medium text-ink">
                  {c.name || "—"}
                  {c.role ? <span className="block text-[0.8125rem] font-normal text-ink-3">{c.role}</span> : null}
                </p>
                <p className="text-ink-2">{[c.phone, c.mobile].filter(Boolean).join(" · ") || "—"}</p>
                <p className="break-all text-ink-2">{c.email ? <a className="hover:text-ink" href={`mailto:${c.email}`}>{c.email}</a> : "—"}</p>
                <p className="break-all text-ink-3">{c.accountingEmail ? `Contabilitate: ${c.accountingEmail}` : ""}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-ink-3">Nicio persoană de contact.</p>
        )}
      </Panel>
      <Panel title="Date bancare">
        {d.banks.length ? (
          <ul className="divide-y divide-line">
            {d.banks.map((b, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-2.5 text-[0.875rem] first:pt-0 last:pb-0">
                <span className="break-all font-mono text-ink">{b.iban}</span>
                <span className="text-ink-2">{[b.bank, b.currency, b.swift].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-ink-3">Niciun cont bancar.</p>
        )}
      </Panel>
    </div>
  );
}

/** Blochează / Deblochează + Arhivează buttons for a detail page header. */
export function PartnerActions({ id, blocked }: { id: string; blocked?: boolean }) {
  return (
    <>
      {blocked ? (
        <ActionButton action={blockPartner} fields={{ id, mode: "unblock" }} confirm="Deblochezi partenerul?" className="a-btn">
          <ShieldCheck size={15} /> Deblochează partener
        </ActionButton>
      ) : null}
      <ActionButton action={archivePartner} fields={{ id }} confirm="Arhivezi partenerul? Nu va mai apărea în liste." className="a-btn a-btn-danger">
        <Trash2 size={15} /> Arhivează
      </ActionButton>
    </>
  );
}

/** Block form with a mandatory reason (shown in the Informații tab while the partner is not blocked). */
export function BlockPanel({ id, blocked }: { id: string; blocked?: boolean }) {
  if (blocked) return null;
  return (
    <Panel title="Blochează partenerul" subtitle="Un partener blocat nu mai poate fi ales în comenzi noi.">
      <ActionForm action={blockPartner} className="flex flex-wrap items-start gap-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="mode" value="block" />
        <div className="min-w-[220px] flex-1">
          <input name="reason" className="a-input" placeholder="Motivul blocării" aria-label="Motivul blocării" />
          <FieldError name="reason" />
        </div>
        <SubmitButton className="a-btn a-btn-danger">
          <Lock size={15} /> Blochează partener
        </SubmitButton>
      </ActionForm>
    </Panel>
  );
}

/** Documente tab: upload form + list. `docTypes` are the selectable types. */
export function PartnerFiles({ id, files, docTypes }: { id: string; files?: PartnerBase["files"]; docTypes: readonly string[] }) {
  const list = [...(files ?? [])].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  return (
    <div className="space-y-6">
      <Panel title="Încarcă document" subtitle="PDF, JPG, PNG, WEBP, HEIC sau XML, maximum 20 MB.">
        <ActionForm action={uploadPartnerFile} resetOnSuccess className="grid grid-cols-12 items-end gap-3">
          <input type="hidden" name="id" value={id} />
          <Field label="Tip document" name="docType" className="col-span-12 sm:col-span-4">
            <select id="docType" name="docType" className="a-select" defaultValue={docTypes[docTypes.length - 1]}>
              <SelectOptions options={docTypes} />
            </select>
          </Field>
          <Field label="Fișier" name="file" className="col-span-12 sm:col-span-5">
            <input id="file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.xml" className="a-input" />
            <FieldError name="file" />
          </Field>
          <div className="col-span-12 sm:col-span-3">
            <SubmitButton>
              <Upload size={15} /> Încarcă
            </SubmitButton>
          </div>
        </ActionForm>
      </Panel>
      <Panel title="Documente" flush>
        {list.length ? (
          <ul className="divide-y divide-line">
            {list.map((f) => (
              <li key={f.path} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[0.875rem]">
                <FileText size={16} className="shrink-0 text-ink-3" aria-hidden />
                <div className="min-w-0 flex-1">
                  <Link href={fileHref(f.path)} target="_blank" className="break-all font-medium text-ink hover:underline">
                    {f.name}
                  </Link>
                  <p className="text-[0.75rem] text-ink-3">
                    {f.docType ?? "Document"} · {fmtDate(f.uploadedAt)}
                    {f.uploadedBy ? ` · ${f.uploadedBy}` : ""}
                    {f.size ? ` · ${Math.max(1, Math.round(f.size / 1024))} KB` : ""}
                  </p>
                </div>
                <ActionButton action={removePartnerFile} fields={{ id, path: f.path }} confirm="Ștergi documentul?" className="a-btn a-btn-sm a-btn-ghost">
                  <Trash2 size={14} /> Șterge
                </ActionButton>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-6 text-[0.875rem] text-ink-3">Niciun document încărcat.</p>
        )}
      </Panel>
    </div>
  );
}
