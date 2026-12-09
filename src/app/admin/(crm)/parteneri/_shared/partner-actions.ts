"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { guard, req, str, type ActionState } from "@/lib/tms/forms";
import type { PartnerBase } from "@/lib/tms/kinds";
import type { TmsRecord } from "@/lib/tms/types";
import { PARTNER_ROUTE, type PartnerKind } from "./partner-io";

const MAX_BYTES = 20 * 1024 * 1024;
const ALLOWED = /\.(pdf|jpe?g|png|webp|heic|xml)$/i;

async function loadPartner(id: string): Promise<{ rec: TmsRecord<PartnerBase>; kind: PartnerKind; route: string }> {
  const { store } = await tms();
  const rec = await store.get<PartnerBase>(id);
  if (!rec || (rec.kind !== "client" && rec.kind !== "carrier" && rec.kind !== "vendor")) throw new Error("Partenerul nu mai există.");
  return { rec, kind: rec.kind, route: PARTNER_ROUTE[rec.kind] };
}

/** Block / unblock a partner (fields: id, mode = "block" | "unblock", reason). */
export async function blockPartner(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const { route } = await loadPartner(id);
    const unblock = str(fd, "mode") === "unblock";
    const reason = str(fd, "reason");
    if (!unblock && !reason) return { error: "Scrie motivul blocării.", fieldErrors: { reason: "Scrie motivul blocării." } };
    await store.update<PartnerBase>(id, { data: { blocked: unblock ? false : true, blockedReason: unblock ? undefined : reason } }, actor, {
      action: "updated",
      message: unblock ? "Partener deblocat" : `Partener blocat: ${reason}`,
    });
    revalidatePath(route);
    revalidatePath(`${route}/${id}`);
    return { ok: true, message: unblock ? "Partenerul a fost deblocat." : "Partenerul a fost blocat." };
  });
}

export async function archivePartner(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const { route } = await loadPartner(id);
    await store.update(id, { archived: true }, actor);
    revalidatePath(route);
    return { ok: true, redirectTo: route };
  });
}

/** Upload a document (fields: id, docType, file) into data.files. */
export async function uploadPartnerFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor, user } = await tms();
    const id = req(fd, "id");
    const { rec, route } = await loadPartner(id);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Alege un fișier.", fieldErrors: { file: "Alege un fișier." } };
    if (file.size > MAX_BYTES) return { error: "Fișierul depășește 20 MB.", fieldErrors: { file: "Maximum 20 MB." } };
    if (!ALLOWED.test(file.name)) return { error: "Tip de fișier neacceptat (pdf, jpg, png, webp, heic, xml).", fieldErrors: { file: "Tip neacceptat." } };
    const docType = str(fd, "docType") ?? "Altul";
    const path = await store.uploadFile(id, { name: file.name, type: file.type || "application/octet-stream", bytes: new Uint8Array(await file.arrayBuffer()) });
    const files = [...(rec.data.files ?? []), { path, name: file.name, docType, size: file.size, uploadedAt: new Date().toISOString(), uploadedBy: user.name }];
    await store.update<PartnerBase>(id, { data: { files } }, actor, { action: "file", message: `${docType}: ${file.name}` });
    revalidatePath(`${route}/${id}`);
    return { ok: true, message: "Documentul a fost încărcat." };
  });
}

export async function removePartnerFile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const id = req(fd, "id");
    const path = req(fd, "path");
    const { rec, route } = await loadPartner(id);
    const files = (rec.data.files ?? []).filter((f) => f.path !== path);
    await store.update<PartnerBase>(id, { data: { files } }, actor, { action: "file", message: "Document șters" });
    try {
      await store.deleteFile(path);
    } catch {
      /* file already gone */
    }
    revalidatePath(`${route}/${id}`);
    return { ok: true, message: "Documentul a fost șters." };
  });
}
