/** ANAF e-Factura REST client (OAuth variant). SERVER ONLY. Facts: docs/anaf-efactura.md. */
import { unzipSync } from "fflate";
import { AnafNotConnectedError, anafEnv } from "./oauth";

if (typeof window !== "undefined") {
  throw new Error("lib/anaf/efactura must never be bundled for the browser");
}

const TIMEOUT_MS = 30_000;
const base = () => `https://api.anaf.ro/${anafEnv()}/FCTEL/rest`;

export type UploadStandard = "UBL" | "CN" | "CII" | "RASP";

const unescapeXml = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attr = (xml: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "i").exec(xml)?.[1];
const allAttr = (xml: string, name: string) => [...xml.matchAll(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, "gi"))].map((m) => unescapeXml(m[1]).trim()).filter(Boolean);

async function call(token: string, path: string, init?: { method?: "GET" | "POST"; body?: string }): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${base()}${path}`, {
      method: init?.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init?.body ? { "Content-Type": "text/plain" } : {}) },
      body: init?.body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new Error("ANAF nu răspunde (timp depășit). Încearcă din nou în câteva minute.");
  }
  if (res.status === 401 || res.status === 403) throw new AnafNotConnectedError("ANAF a refuzat accesul. Reconectează-te la SPV (certificatul trebuie să aibă drepturi SPV pentru firmă).");
  return res;
}

export type UploadResult = { ok: boolean; index?: string; errors?: string[] };

export async function upload(token: string, xml: string, opts: { cif: string; standard: UploadStandard; extern?: boolean }): Promise<UploadResult> {
  const qs = new URLSearchParams({ standard: opts.standard, cif: opts.cif });
  if (opts.extern) qs.set("extern", "DA");
  const res = await call(token, `/upload?${qs}`, { method: "POST", body: xml });
  const text = await res.text();
  const index = attr(text, "index_incarcare");
  const exec = attr(text, "ExecutionStatus");
  const errors = allAttr(text, "errorMessage");
  if (index && exec !== "1") return { ok: true, index };
  if (!errors.length) errors.push(res.ok ? "ANAF nu a acceptat fișierul (răspuns fără detalii)." : `ANAF a răspuns cu eroare (${res.status}).`);
  return { ok: false, errors };
}

export type StatusResult = { stare: "ok" | "nok" | "in prelucrare" | "necunoscut" | (string & {}); downloadId?: string; errors?: string[] };

export async function status(token: string, index: string): Promise<StatusResult> {
  const res = await call(token, `/stareMesaj?id_incarcare=${encodeURIComponent(index)}`);
  const text = await res.text();
  const stare = attr(text, "stare");
  const errors = allAttr(text, "errorMessage");
  if (!stare) return { stare: "necunoscut", errors: errors.length ? errors : [`Răspuns ANAF neașteptat (${res.status}).`] };
  return { stare: unescapeXml(stare).trim().toLowerCase(), downloadId: attr(text, "id_descarcare"), errors: errors.length ? errors : undefined };
}

export type SpvMessage = { id: string; tip: string; dataCreare: string; cif?: string; cifEmitent?: string; cifBeneficiar?: string; idSolicitare?: string; detalii?: string };
export type MessageFilter = "E" | "T" | "P" | "R";

const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : undefined);

export async function listMessages(token: string, zile: number, cif: string, filtru?: MessageFilter): Promise<SpvMessage[]> {
  const qs = new URLSearchParams({ zile: String(Math.min(60, Math.max(1, Math.round(zile)))), cif });
  if (filtru) qs.set("filtru", filtru);
  const res = await call(token, `/listaMesajeFactura?${qs}`);
  const j = (await res.json().catch(() => null)) as { mesaje?: Record<string, unknown>[]; eroare?: unknown } | null;
  if (!j) throw new Error(`Răspuns ANAF neașteptat la lista de mesaje (${res.status}).`);
  if (typeof j.eroare === "string" && j.eroare) throw new Error(`ANAF: ${j.eroare}`);
  return (j.mesaje ?? []).flatMap((m) => {
    const id = s(m.id);
    if (!id) return [];
    return [{ id, tip: s(m.tip) ?? "", dataCreare: s(m.data_creare) ?? "", cif: s(m.cif), cifEmitent: s(m.cif_emitent), cifBeneficiar: s(m.cif_beneficiar), idSolicitare: s(m.id_solicitare), detalii: s(m.detalii) }];
  });
}

export type Downloaded = { xml: string; signature?: string; files: string[]; errors: string[] };

export async function download(token: string, id: string): Promise<Downloaded> {
  const res = await call(token, `/descarcare?id=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`Descărcarea de la ANAF a eșuat (${res.status}).`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new Error("Arhiva primită de la ANAF nu poate fi citită.");
  }
  const files = Object.keys(entries);
  const dec = (n: string) => new TextDecoder("utf-8").decode(entries[n]);
  const sig = files.find((f) => /^semnatura/i.test(f.split("/").pop() ?? ""));
  const main = files.find((f) => f !== sig && /\.xml$/i.test(f)) ?? files.find((f) => f !== sig);
  const xml = main ? dec(main) : "";
  return { xml, signature: sig ? dec(sig) : undefined, files, errors: allAttr(xml, "errorMessage") };
}
