"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { isAdminDemo } from "@/lib/admin/demo";
import { clientIpFrom, hashIp, rateLimit } from "@/lib/leads/request-meta";
import { ORDER_DOC_TYPES, type OrderData, type OrderDocType, type OrderFile } from "@/lib/tms/kinds";
import { getTmsStore } from "@/lib/tms/store";
import { verifyUploadToken } from "@/lib/tms/upload-link";
import { CARRIER_DOC_TYPES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, POSITION_MIN_GAP_MS, type PositionState, type UploadState } from "./shared";

const UPLOADER = "Transportator (link QR)";
const ALLOWED_EXT = /\.(pdf|jpe?g|png|webp|heic)$/i;
const MAX_FILES = 10;

const err = (message: string): UploadState => ({ status: "error", message });

function startsWith(b: Uint8Array, sig: number[], offset = 0) {
  return sig.every((v, i) => b[offset + i] === v);
}

/** Returns the canonical MIME type if the bytes match the extension, else null. */
function sniff(name: string, b: Uint8Array): string | null {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "pdf") return startsWith(b, [0x25, 0x50, 0x44, 0x46]) ? "application/pdf" : null;
  if (ext === "jpg" || ext === "jpeg") return startsWith(b, [0xff, 0xd8, 0xff]) ? "image/jpeg" : null;
  if (ext === "png") return startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ? "image/png" : null;
  if (ext === "webp") return startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8) ? "image/webp" : null;
  if (ext === "heic") return startsWith(b, [0x66, 0x74, 0x79, 0x70], 4) ? "image/heic" : null; // "ftyp" box
  return null;
}

const safeName = (n: string) => n.replace(/[\\/\u0000-\u001f]/g, "_").slice(-120) || "document";

export async function uploadCarrierDocs(orderId: string, token: string, _prev: UploadState, fd: FormData): Promise<UploadState> {
  try {
    if (!verifyUploadToken(orderId, token)) return err("Link invalid sau expirat. / Invalid or expired link.");

    const docType = String(fd.get("docType") ?? "") as OrderDocType;
    if (!CARRIER_DOC_TYPES.some((t) => t.value === docType)) return err("Alege tipul documentului. / Choose the document type.");
    const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return err("Alege cel puțin un fișier. / Choose at least one file.");
    if (files.length > MAX_FILES) return err(`Maximum ${MAX_FILES} fișiere odată. / Max ${MAX_FILES} files at once.`);
    let total = 0;
    for (const f of files) {
      if (!ALLOWED_EXT.test(f.name)) return err(`„${f.name}”: format neacceptat (pdf, jpg, png, webp, heic). / Unsupported format.`);
      if (f.size > MAX_FILE_BYTES) return err(`„${f.name}” depășește 4 MB. / exceeds 4 MB.`);
      total += f.size;
    }
    if (total > MAX_TOTAL_BYTES) return err("Total prea mare (max 4 MB). Încarcă fișierele pe rând. / Total too large (max 4 MB): upload files one at a time.");
    const note = String(fd.get("note") ?? "").trim().slice(0, 300);

    const ip = await hashIp(clientIpFrom(await headers()));
    const rl = rateLimit(`carrier-docs:${ip}`, { limit: 20, windowMs: 15 * 60_000 });
    if (!rl.allowed) return err(`Prea multe încărcări. Încearcă peste ${Math.ceil(rl.retryAfterSeconds / 60)} min. / Too many uploads, try again later.`);

    if (isAdminDemo()) return { status: "demo" };

    const store = await getTmsStore();
    if (!store) return err("Serviciul nu este disponibil momentan. / Service temporarily unavailable.");
    const order = await store.get<OrderData>(orderId);
    if (!order || order.kind !== "order" || order.archived) return err("Link invalid sau expirat. / Invalid or expired link.");

    // Validate every file's content before saving anything.
    const prepared: { name: string; type: string; bytes: Uint8Array }[] = [];
    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniff(f.name, bytes);
      if (!type) return err(`„${f.name}”: conținutul nu corespunde formatului. / file content does not match its type.`);
      prepared.push({ name: safeName(f.name), type, bytes });
    }

    const label = ORDER_DOC_TYPES[docType];
    const received: { name: string; label: string }[] = [];
    let current = order.data.files ?? [];
    for (const p of prepared) {
      const path = await store.uploadFile(orderId, p);
      const entry: OrderFile = { path, name: p.name, docType, size: p.bytes.byteLength, uploadedAt: new Date().toISOString(), uploadedBy: UPLOADER };
      current = [...current, entry];
      await store.update<OrderData>(orderId, { data: { files: current } }, { id: null, name: UPLOADER }, { action: "file", message: `${label} încărcat prin link QR: ${p.name}${note ? ` (notă: ${note})` : ""}` });
      received.push({ name: p.name, label });
    }
    revalidatePath(`/admin/comenzi/${orderId}`);
    revalidatePath(`/documente/${orderId}/${token}`);
    return { status: "ok", received };
  } catch (e) {
    if (e instanceof Error && e.message.includes("Mod demo")) return { status: "demo" };
    return err("Încărcarea nu a reușit. Încearcă din nou. / Upload failed, please try again.");
  }
}

const MAX_POSITIONS = 300;
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });
const posErr = (message: string): PositionState => ({ status: "error", message });

/** Truck position from the driver's phone. Public (HMAC token), so everything is validated again here. */
export async function sendTruckPosition(orderId: string, token: string, input: { lat: number; lon: number; accuracy?: number }): Promise<PositionState> {
  try {
    if (!verifyUploadToken(orderId, token)) return posErr("Link invalid sau expirat. / Invalid or expired link.");
    const lat = Number(input?.lat);
    const lon = Number(input?.lon);
    const acc = input?.accuracy == null ? undefined : Number(input.accuracy);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) return posErr("Poziție invalidă. / Invalid position.");
    if (acc !== undefined && (!Number.isFinite(acc) || acc < 0 || acc > 1_000_000)) return posErr("Poziție invalidă. / Invalid position.");

    const ip = await hashIp(clientIpFrom(await headers()));
    const rl = rateLimit(`truck-pos:${orderId}:${ip}`, { limit: 1, windowMs: POSITION_MIN_GAP_MS });
    if (!rl.allowed) return posErr(`Ai trimis deja poziția. Încearcă peste ${rl.retryAfterSeconds} s. / Already sent, try again in ${rl.retryAfterSeconds} s.`);

    if (isAdminDemo()) return { status: "demo" };

    const store = await getTmsStore();
    if (!store) return posErr("Serviciul nu este disponibil momentan. / Service temporarily unavailable.");
    const order = await store.get<OrderData>(orderId);
    if (!order || order.kind !== "order" || order.archived) return posErr("Link invalid sau expirat. / Invalid or expired link.");

    const at = new Date().toISOString();
    const point = { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6, at, ...(acc !== undefined ? { accuracy: Math.round(acc) } : {}) };
    const positions = [...(order.data.positions ?? []), point].slice(-MAX_POSITIONS);
    const prev = order.data.lastPosition?.at;
    // The history only gets an entry for the first position of the day; telemetry keys are ignored by the change diff.
    const firstOfDay = !prev || dayOf(prev) !== dayOf(at);
    await store.update<OrderData>(
      orderId,
      { data: { lastPosition: { ...point, source: "driver" }, positions } },
      { id: null, name: UPLOADER },
      firstOfDay ? { action: "note", message: "Prima poziție a zilei primită de la șofer (link QR)" } : undefined,
    );
    revalidatePath(`/admin/comenzi/${orderId}`);
    return { status: "ok", at };
  } catch (e) {
    if (e instanceof Error && e.message.includes("Mod demo")) return { status: "demo" };
    return posErr("Trimiterea nu a reușit. Încearcă din nou. / Could not send, please try again.");
  }
}
