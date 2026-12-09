"use server";

import { revalidatePath } from "next/cache";
import { getLeadRepository } from "@/lib/leads/repository";
import { vatDigits, vehicleList, type CarrierLead } from "@/lib/leads/types";
import { VEHICLE_LABEL } from "@/lib/leads/labels";
import { isVehicleType } from "@/lib/leads/summary";
import { tms } from "@/lib/tms/store";
import { all, bool, guard, isIsoDate, num, str, type ActionState } from "@/lib/tms/forms";
import { COUNTRIES, FLEET_FEATURES, FLEET_TYPES, type CarrierData } from "@/lib/tms/kinds";
import { savePartnerRecord, vatKey } from "../parteneri/_shared/partner-io";

const date = (v?: string) => (isIsoDate(v) ? v : undefined);

export async function saveCarrier(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    return savePartnerRecord<CarrierData>({
      store,
      actor,
      kind: "carrier",
      fd,
      extra: (f) => {
        const cmr = {
          insurer: str(f, "cmr.insurer"),
          policy: str(f, "cmr.policy"),
          amount: num(f, "cmr.amount"),
          expiry: date(str(f, "cmr.expiry")),
        };
        const hasCmr = Object.values(cmr).some((v) => v !== undefined);
        return {
          isOwnCompany: bool(f, "isOwnCompany"),
          fleetTypes: all(f, "fleetTypes").filter((v) => (FLEET_TYPES as readonly string[]).includes(v)),
          features: all(f, "features").filter((v) => (FLEET_FEATURES as readonly string[]).includes(v)),
          countries: all(f, "countries").filter((v) => v in COUNTRIES),
          cmrInsurance: hasCmr ? cmr : undefined,
          licenceNumber: str(f, "licenceNumber"),
          licenceExpiry: date(str(f, "licenceExpiry")),
        };
      },
    });
  });
}

const looksIso = (v?: string) => (v && /^[A-Za-z]{2}$/.test(v.trim()) ? v.trim().toUpperCase() : undefined);

function leadToCarrier(l: CarrierLead): CarrierData {
  const vehicles = vehicleList(l.details).map((v) => (isVehicleType(v) ? VEHICLE_LABEL[v] : v));
  const country = looksIso(l.details.country) ?? Object.entries(COUNTRIES).find(([, n]) => n.toLowerCase() === (l.details.country ?? "").trim().toLowerCase())?.[0];
  const notes = [
    "Importat din înscrierea de pe site.",
    vehicles.length ? `Vehicule declarate: ${vehicles.join(", ")}.` : "",
    l.details.fleetSize ? `Dimensiune flotă: ${l.details.fleetSize}.` : "",
    l.details.regions ? `Regiuni: ${l.details.regions}.` : "",
    l.details.cmrInsurance === "yes" ? "Declară asigurare CMR." : "",
    l.details.message ?? "",
  ]
    .filter(Boolean)
    .join("\n");
  const data: CarrierData = {
    name: l.companyName || l.contactPerson,
    vatNumber: l.vatNumber ? l.vatNumber.toUpperCase().replace(/\s+/g, "") : undefined,
    vatPayer: l.anaf?.vatPayer,
    regNumber: l.anaf?.regCom,
    address: { address: l.anaf?.address, country: country ?? (l.vatNumber && !/^RO/i.test(l.vatNumber) ? undefined : "RO") },
    source: "Site",
    notes,
    contacts: [{ name: l.contactPerson, phone: l.phone, email: l.email }],
    banks: [],
    licenceNumber: l.details.licenceNumber,
    countries: country ? [country] : undefined,
    leadId: l.id,
  };
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) as CarrierData;
}

/** Creates carrier records from approved website carrier leads that are not imported yet. */
export async function importCarriersFromLeads(_prev: ActionState, _fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const repo = await getLeadRepository();
    if (!repo) return { error: "Baza de lead-uri nu este configurată." };
    const [leads, existing] = await Promise.all([repo.carriers(), store.all<CarrierData>("carrier", undefined)]);
    const haveLead = new Set(existing.map((c) => c.data.leadId).filter(Boolean));
    const haveVat = new Set(existing.map((c) => vatKey(c.data.vatNumber)).filter(Boolean));
    let created = 0;
    let skipped = 0;
    for (const l of leads) {
      const k = l.vatNumber ? vatDigits(l.vatNumber) : "";
      if (haveLead.has(l.id) || (k && haveVat.has(k))) {
        skipped++;
        continue;
      }
      const data = leadToCarrier(l);
      await store.insert<CarrierData>("carrier", { title: data.name, data }, actor, "Importat din înscrierile de pe site");
      haveLead.add(l.id);
      if (k) haveVat.add(k);
      created++;
    }
    revalidatePath("/admin/transportatori");
    return {
      ok: true,
      message: created ? `Au fost importați ${created} transportatori${skipped ? ` (${skipped} existau deja)` : ""}.` : leads.length ? "Nu există înscrieri noi de importat." : "Nu există transportatori aprobați pe site.",
    };
  });
}
