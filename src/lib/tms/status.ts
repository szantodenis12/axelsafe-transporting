/** Status label + colour tone per module (badges, charts). Isomorphic. */
import {
  CARRIER_INVOICE_STATUS,
  EFACTURA_STATUS,
  INCIDENT_STATUS,
  INVOICE_STATUS,
  ORDER_STATUS,
  QUOTE_STATUS,
  TASK_STATUS,
  VEHICLE_STATUS,
} from "./kinds";

export type Tone = "blue" | "green" | "amber" | "red" | "violet" | "teal" | "grey";

type StatusMap = Record<string, { label: string; tone: Tone }>;
const build = (labels: Record<string, string>, tones: Record<string, Tone>): StatusMap =>
  Object.fromEntries(Object.entries(labels).map(([k, label]) => [k, { label, tone: tones[k] ?? "grey" }]));

export const STATUS: Record<string, StatusMap> = {
  order: build(ORDER_STATUS, { pending: "amber", in_progress: "blue", loaded: "violet", unloaded: "teal", docs_pending: "amber", done: "green", cancelled: "red", no_invoice: "grey" }),
  quote: build(QUOTE_STATUS, { available: "blue", offered: "violet", ordered: "green", lost: "red", cancelled: "grey" }),
  invoice: build(INVOICE_STATUS, { unpaid: "amber", partial: "blue", paid: "green", cancelled: "grey" }),
  carrier_invoice: build(CARRIER_INVOICE_STATUS, { unpaid: "amber", partial: "blue", paid: "green", blocked: "red", docs_pending: "violet" }),
  vendor_invoice: build({ unpaid: "Neplătită", partial: "Parțial", paid: "Plătită" }, { unpaid: "amber", partial: "blue", paid: "green" }),
  efactura: build(EFACTURA_STATUS, { not_validated: "amber", invalid: "red", sent: "blue", confirmed: "green", exempt: "grey" }),
  task: build(TASK_STATUS, { todo: "grey", doing: "blue", waiting: "amber", done: "green" }),
  incident: build(INCIDENT_STATUS, { active: "red", resolved: "green", unresolved: "amber" }),
  vehicle: build(VEHICLE_STATUS, { active: "green", inactive: "amber", sold: "grey" }),
  expense: build({ unpaid: "Neplătită", paid: "Plătită" }, { unpaid: "amber", paid: "green" }),
};

export function statusOf(kind: string, status?: string | null): { label: string; tone: Tone } {
  if (!status) return { label: "—", tone: "grey" };
  return STATUS[kind]?.[status] ?? { label: status, tone: "grey" };
}
