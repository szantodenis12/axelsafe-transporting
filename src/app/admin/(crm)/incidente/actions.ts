"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, guard, isIsoDate, num, req, str, type ActionState } from "@/lib/tms/forms";
import { CURRENCIES, INCIDENT_STATUS, INCIDENT_TYPES, type ClientData, type CarrierData, type DriverData, type IncidentData } from "@/lib/tms/kinds";

export async function saveIncident(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = str(fd, "id");
    const type = req(fd, "type");
    const status = req(fd, "status");
    const date = req(fd, "date");
    const fieldErrors: Record<string, string> = {};
    if (!(type in INCIDENT_TYPES)) fieldErrors.type = "Alege tipul.";
    if (!(status in INCIDENT_STATUS)) fieldErrors.status = "Alege statusul.";
    if (!isIsoDate(date)) fieldErrors.date = "Alege data.";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const kindRaw = str(fd, "partnerKind");
    const partnerKind: IncidentData["partnerKind"] = kindRaw === "client" || kindRaw === "carrier" || kindRaw === "driver" ? kindRaw : undefined;
    const partnerId = partnerKind ? str(fd, "partnerId") : undefined;
    let partnerName: string | undefined;
    if (partnerKind && partnerId) {
      const p = await store.get<ClientData | CarrierData | DriverData>(partnerId);
      partnerName = p ? ("name" in p.data ? p.data.name : undefined) : undefined;
    }
    const cur = CURRENCIES.find((c) => c === str(fd, "currency"));
    const cost = num(fd, "cost");
    const fields = {
      partnerKind,
      partnerId,
      partnerName,
      orderId: str(fd, "orderId"),
      date,
      type: type as keyof typeof INCIDENT_TYPES,
      description: str(fd, "description"),
      cost,
      currency: cost != null ? (cur ?? "EUR") : undefined,
    };
    const label = (n?: string) => [n, partnerName ?? INCIDENT_TYPES[fields.type]].filter(Boolean).join(" · ");
    if (id) {
      const rec = await store.get(id);
      await store.update<IncidentData>(id, { title: label(rec?.number), status, data: fields }, actor);
      revalidatePath("/admin/incidente");
      return { ok: true, message: "Incidentul a fost salvat.", redirectTo: "/admin/incidente" };
    }
    const number = await store.nextNumber("incident", { prefix: "INC-" });
    await store.insert<IncidentData>("incident", { number, title: label(number), status, data: clean(fields) }, actor);
    revalidatePath("/admin/incidente");
    return { ok: true, message: "Incidentul a fost înregistrat.", redirectTo: "/admin/incidente" };
  });
}

export async function archiveIncident(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    await store.update(req(fd, "id"), { archived: true }, actor);
    revalidatePath("/admin/incidente");
    return { ok: true, redirectTo: "/admin/incidente" };
  });
}
