"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { clean, str } from "@/lib/tms/forms";
import { COUNTRIES, type CarrierData, type ClientData, type PartnerBase } from "@/lib/tms/kinds";
import { normHeader, normVat, parseCsv } from "./csv";

export type ImportKind = "client" | "carrier";
export type PreviewRow = { n: number; name: string; vat: string; address: string; city: string; country: string; phone: string; email: string; state: "ok" | "dup" | "invalid"; reason?: string };
export type ImportState = {
  stage?: "preview" | "done";
  error?: string;
  kind?: ImportKind;
  text?: string;
  mapping?: { field: string; header: string | null }[];
  rows?: PreviewRow[];
  total?: number;
  ready?: number;
  duplicates?: number;
  invalid?: number;
  created?: number;
};

const FIELDS: { key: "name" | "vat" | "address" | "city" | "country" | "phone" | "email"; label: string; aliases: string[] }[] = [
  { key: "name", label: "Denumire", aliases: ["denumire", "nume", "name", "firma", "companie", "client", "transportator"] },
  { key: "vat", label: "CUI", aliases: ["cui", "cif", "cod fiscal", "cod de identificare fiscala", "vat", "vat number", "cod"] },
  { key: "address", label: "Adresa", aliases: ["adresa", "address", "strada", "sediu"] },
  { key: "city", label: "Localitate", aliases: ["localitate", "oras", "city", "loc"] },
  { key: "country", label: "Tara", aliases: ["tara", "country", "cod tara"] },
  { key: "phone", label: "Telefon", aliases: ["telefon", "tel", "phone", "mobil"] },
  { key: "email", label: "Email", aliases: ["email", "e mail", "mail", "adresa email"] },
];
const COUNTRY_BY_NAME = new Map(Object.entries(COUNTRIES).flatMap(([code, name]) => [[normHeader(name), code] as const, [code.toLowerCase(), code] as const]));
const MAX_BYTES = 1_000_000;
const MAX_ROWS = 2000;

function decode(bytes: Uint8Array) {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  if (!utf8.includes("�")) return utf8;
  try {
    return new TextDecoder("windows-1250").decode(bytes);
  } catch {
    return utf8;
  }
}

/** Preview ("preview") or run ("import") a CSV import of clients / carriers. Skips rows whose CUI already exists. */
export async function importPartners(_prev: ImportState, fd: FormData): Promise<ImportState> {
  try {
    const { store, actor } = await tms();
    const kind: ImportKind = str(fd, "kind") === "carrier" ? "carrier" : "client";
    const intent = str(fd, "intent") === "import" ? "import" : "preview";
    const file = fd.get("file");
    let text: string;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_BYTES) return { error: "Fișierul este prea mare (maximum 1 MB).", kind };
      text = decode(new Uint8Array(await file.arrayBuffer()));
    } else {
      text = typeof fd.get("csv") === "string" ? (fd.get("csv") as string) : "";
    }
    if (!text.trim()) return { error: "Alege un fișier CSV.", kind };

    const table = parseCsv(text);
    if (table.length < 2) return { error: "Fișierul nu conține rânduri de date (prima linie trebuie să fie antetul).", kind };
    const headers = table[0].map(normHeader);
    const idx = new Map<string, number>();
    for (const f of FIELDS) {
      const i = headers.findIndex((h) => f.aliases.includes(h));
      if (i >= 0) idx.set(f.key, i);
    }
    const mapping = FIELDS.map((f) => ({ field: f.label, header: idx.has(f.key) ? table[0][idx.get(f.key) as number] : null }));
    if (!idx.has("name")) return { error: "Nu am găsit coloana „Denumire” în antet. Coloane acceptate: Denumire, CUI, Adresa, Localitate, Tara, Telefon, Email.", kind, mapping };

    const existing = new Set((await store.all<PartnerBase>(kind)).map((r) => normVat(r.data.vatNumber)).filter(Boolean));
    const seen = new Set<string>();
    const cell = (r: string[], key: string) => (idx.has(key) ? r[idx.get(key) as number] ?? "" : "");
    const parsed: PreviewRow[] = table.slice(1, MAX_ROWS + 1).map((r, i) => {
      const name = cell(r, "name");
      const vat = cell(r, "vat");
      const rawCountry = cell(r, "country");
      const country = rawCountry ? COUNTRY_BY_NAME.get(normHeader(rawCountry)) ?? rawCountry.toUpperCase().slice(0, 2) : "RO";
      const row: PreviewRow = { n: i + 2, name, vat, address: cell(r, "address"), city: cell(r, "city"), country, phone: cell(r, "phone"), email: cell(r, "email"), state: "ok" };
      const nv = normVat(vat);
      if (!name) return { ...row, state: "invalid", reason: "Lipsește denumirea" };
      if (nv && (existing.has(nv) || seen.has(nv))) return { ...row, state: "dup", reason: "CUI existent" };
      if (nv) seen.add(nv);
      return row;
    });
    const ready = parsed.filter((r) => r.state === "ok");
    const base: ImportState = {
      kind,
      text,
      mapping,
      total: parsed.length,
      ready: ready.length,
      duplicates: parsed.filter((r) => r.state === "dup").length,
      invalid: parsed.filter((r) => r.state === "invalid").length,
    };

    if (intent === "preview") return { ...base, stage: "preview", rows: parsed.slice(0, 25) };

    let created = 0;
    for (const r of ready) {
      const data: PartnerBase = clean<PartnerBase>({
        name: r.name,
        vatNumber: r.vat || undefined,
        address: clean({ address: r.address || undefined, city: r.city || undefined, country: r.country || "RO" }),
        contacts: r.phone || r.email ? [clean({ phone: r.phone || undefined, email: r.email || undefined })] : [],
        banks: [],
      });
      if (kind === "client") await store.insert<ClientData>("client", { title: r.name, data: data as ClientData }, actor);
      else await store.insert<CarrierData>("carrier", { title: r.name, data: data as CarrierData }, actor);
      created += 1;
    }
    revalidatePath(kind === "client" ? "/admin/clienti" : "/admin/transportatori");
    return { ...base, stage: "done", text: undefined, created, rows: undefined };
  } catch (err) {
    if (err && typeof err === "object" && "digest" in err && String((err as { digest: unknown }).digest).startsWith("NEXT_")) throw err;
    console.error("[import-export]", err instanceof Error ? err.message : err);
    return { error: "Importul nu a reușit. Verifică fișierul și încearcă din nou." };
  }
}
