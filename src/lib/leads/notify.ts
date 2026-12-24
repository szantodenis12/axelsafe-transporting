/**
 * E-mail for new website leads via the Resend REST API (plain fetch, no SDK).
 * Active only when RESEND_API_KEY and LEADS_NOTIFY_TO are set.
 *  - notifyNewLead: after a DB write; never throws (a failed e-mail must not fail the lead write).
 *  - sendLeadEmail: returns whether Resend accepted the mail; used by the email-only fallback
 *    (no lead store yet), where the e-mail IS the delivery. Written in Romanian for the dispatch team.
 */
import { companyData } from "@/content/companyData";
import { siteUrl } from "@/lib/site";
import { CALLBACK_TIME_LABEL, CHANNEL_LABEL, TYPE_LABEL } from "./labels";
import { leadSummary, vehicleLabels, type SummaryLead } from "./summary";
import { leadTitle, type Lead, type NewLead } from "./types";

if (typeof window !== "undefined") {
  throw new Error("leads/notify must never be bundled for the browser");
}

export function isNotifyConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.LEADS_NOTIFY_TO);
}

/** What the e-mail needs. A stored `Lead` satisfies it as-is; a `NewLead` goes through `mailLeadFromNew`. */
export type MailLead = Pick<
  NewLead,
  "requestId" | "companyName" | "contactPerson" | "email" | "phone" | "vatNumber" | "sourceChannel" | "source" | "utm"
> &
  SummaryLead;

/** NewLead.details is not correlated with `type`, so narrow it explicitly (no casts). */
export function mailLeadFromNew(n: NewLead): MailLead {
  const common = {
    requestId: n.requestId,
    companyName: n.companyName,
    contactPerson: n.contactPerson,
    email: n.email,
    phone: n.phone,
    vatNumber: n.vatNumber,
    sourceChannel: n.sourceChannel,
    source: n.source,
    utm: n.utm,
  };
  const d = n.details;
  if (n.type === "quote" && "pickupLocation" in d) return { ...common, type: "quote", details: d };
  if (n.type === "callback" && "preferredTime" in d) return { ...common, type: "callback", details: d };
  if (n.type === "carrier" && "vehicleTypes" in d) return { ...common, type: "carrier", details: d };
  throw new Error(`lead type/details mismatch (${n.type})`);
}

function typeLine(lead: MailLead) {
  if (lead.type === "quote" && lead.details.mode === "quick") return "Cerere rapidă de ofertă";
  return TYPE_LABEL[lead.type];
}

/** Summary without the "cerere rapidă" suffix (the type line already says it). */
const shortSummary = (lead: MailLead) =>
  lead.type === "quote" ? `${lead.details.pickupLocation} → ${lead.details.deliveryLocation}` : leadSummary(lead);

function detailLines(lead: MailLead): [string, string | undefined][] {
  if (lead.type === "quote") {
    const d = lead.details;
    return [
      ["Rută", `${d.pickupLocation} → ${d.deliveryLocation}`],
      ["Marfă", d.cargoDescription],
      ["Greutate / unități", d.weight],
      ["Data încărcării", d.pickupDate],
      ["Data livrării", d.deliveryDate],
      [d.mode === "quick" ? "Notă" : "Alte cerințe", d.additional],
    ];
  }
  if (lead.type === "callback") {
    return [["Când să sunăm", CALLBACK_TIME_LABEL[lead.details.preferredTime] ?? lead.details.preferredTime]];
  }
  const d = lead.details;
  return [
    ["CUI / cod TVA", lead.vatNumber],
    ["Țara", d.country],
    ["Vehicule", vehicleLabels(lead).join(", ")],
    ["Nr. vehicule", d.fleetSize],
    ["Asigurare CMR", d.cmrInsurance === "yes" ? "Da (declarat)" : d.cmrInsurance === "no" ? "Nu" : undefined],
    ["Licență transport", d.licenceNumber],
    ["Zone / rute", d.regions],
    ["Mesaj", d.message],
  ];
}

/** Quick quote and callback forms collect no e-mail: a reply cannot reach the customer. */
const phoneOnly = (lead: MailLead) => !lead.email;

function renderText(lead: MailLead, crmLine: string) {
  const lines: string[] = [
    ...(phoneOnly(lead)
      ? [`Clientul a lăsat doar telefonul: ${lead.phone ?? "necompletat"}`, "Sunați-l: un Reply la acest e-mail NU ajunge la el.", ""]
      : []),
    `${typeLine(lead)}: ${shortSummary(lead)}`,
    crmLine,
    "",
    `Firmă:     ${lead.companyName ?? "necompletat"}`,
    `Persoană:  ${lead.contactPerson}`,
    `Telefon:   ${lead.phone ?? "necompletat"}`,
    `E-mail:    ${lead.email ?? "necompletat"}`,
    `Canal:     ${CHANNEL_LABEL[lead.sourceChannel]}`,
    "",
  ];
  for (const [label, value] of detailLines(lead)) {
    if (!value) continue;
    lines.push(`${label}:`, value, "");
  }
  if (lead.source) lines.push(`Pagina: ${lead.source}`);
  if (lead.utm && Object.keys(lead.utm).length) lines.push(`UTM: ${JSON.stringify(lead.utm)}`);
  lines.push(`ID cerere: ${lead.requestId}`);
  lines.push("", "Promisiunea noastră: primul răspuns în mai puțin de o oră.");
  return lines.join("\n");
}

const NOT_SAVED_LINE = "Cererea NU este salvată în CRM (baza de date nu e conectată încă). Păstrați acest e-mail.";

/**
 * Sends the lead e-mail; resolves true only if Resend accepted it. Never throws.
 * `adminUrl` = link to the CRM record; omit it in email-only mode (no record exists).
 */
export async function sendLeadEmail(lead: MailLead, opts: { adminUrl?: string } = {}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.LEADS_NOTIFY_TO;
  if (!apiKey || !to) return false;

  const from = process.env.LEADS_NOTIFY_FROM?.trim() || `AXEL SAFE Website <no-reply@${companyData.domain.value}>`;
  const recipients = to.split(",").map((s) => s.trim()).filter(Boolean);
  const subject = `[Site] ${typeLine(lead)}${phoneOnly(lead) ? " (doar telefon)" : ""}: ${leadTitle(lead)} · ${shortSummary(lead)}`.slice(0, 200);
  const crmLine = opts.adminUrl ? `Deschide în CRM: ${opts.adminUrl}` : NOT_SAVED_LINE;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: recipients,
        // Reply goes to the customer; with no customer e-mail, back to the office instead of the dead no-reply address.
        reply_to: lead.email || recipients[0],
        subject,
        text: renderText(lead, crmLine),
        headers: { "X-Entity-Ref-ID": lead.requestId },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      // Log status only: the body may echo PII.
      console.error(`[leads] notify failed: Resend responded ${res.status} (request ${lead.requestId})`);
    }
    return res.ok;
  } catch (err) {
    console.error(`[leads] notify failed (request ${lead.requestId}):`, err instanceof Error ? err.message : "unknown error");
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Notification after a successful DB write (used in `after()`). Never throws. */
export async function notifyNewLead(lead: Lead): Promise<void> {
  await sendLeadEmail(lead, { adminUrl: `${siteUrl}/admin/leads/${lead.id}` });
}
