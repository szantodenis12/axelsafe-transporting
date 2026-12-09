import { lookupAnaf, anafCui } from "@/lib/admin/anaf";
import { COUNTRIES, EU_VAT_PREFIX } from "@/lib/tms/kinds";

/** Result of an ANAF / VIES check, reduced to what the partner forms need. */
export type CompanyInfo = {
  source: "anaf" | "vies";
  /** Normalised (upper case, no spaces). */
  vatNumber: string;
  country: string;
  name?: string;
  address?: string;
  city?: string;
  county?: string;
  regNumber?: string;
  vatPayer?: boolean;
  /** ANAF: fiscally inactive. VIES: false when the number is not valid. */
  inactive?: boolean;
  /** VIES only: is the VAT number valid in VIES. */
  valid?: boolean;
  caen?: string;
  status?: string;
  note?: string;
  checkedAt: string;
};

export type CompanyLookupResult = { ok: true; company: CompanyInfo } | { ok: false; error: string };

const TIMEOUT_MS = 10_000;
const ISO_BY_PREFIX: Record<string, string> = { EL: "GR" };

export const normalizeVat = (v: string) => v.toUpperCase().replace(/[\s.\-/]/g, "");

const titleCase = (v: string) => v.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());

/** Best-effort split of the ANAF one-line address into locality + county. */
function splitRoAddress(addr: string): { city?: string; county?: string } {
  const county = /(?:JUD\.?|JUDE[TȚ]UL)\s+([^,]+)/i.exec(addr)?.[1]?.trim();
  const city = /(?:MUN\.?|ORȘ\.?|ORS\.?|COM\.?|SAT)\s+([^,]+)/i.exec(addr)?.[1]?.trim();
  if (/SECTOR\s*\d/i.test(addr) && /BUCURE/i.test(addr)) return { city: "București", county: "București" };
  return { city: city ? titleCase(city) : undefined, county: county ? titleCase(county) : undefined };
}

type ViesAnswer = { isValid?: boolean; valid?: boolean; name?: string; address?: string; userError?: string };

async function viesLookup(cc: string, number: string): Promise<CompanyLookupResult> {
  const prefix = EU_VAT_PREFIX[cc] ?? cc;
  const url = `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${encodeURIComponent(prefix)}/vat/${encodeURIComponent(number)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal, cache: "no-store" });
    if (!res.ok) return { ok: false, error: "Serviciul VIES nu răspunde acum. Încearcă din nou peste câteva minute." };
    const j = (await res.json()) as ViesAnswer;
    const valid = j.isValid === true || j.valid === true;
    const clean = (v?: string) => (v && v.trim() && v.trim() !== "---" ? v.replace(/\s*\n\s*/g, ", ").trim() : undefined);
    const err = j.userError && j.userError !== "VALID" ? j.userError : undefined;
    if (!valid && err && err !== "INVALID") return { ok: false, error: "VIES nu a putut verifica numărul acum (" + err + "). Încearcă mai târziu." };
    const iso = ISO_BY_PREFIX[prefix] ?? prefix;
    return {
      ok: true,
      company: {
        source: "vies",
        vatNumber: `${prefix}${number}`,
        country: iso,
        name: clean(j.name),
        address: clean(j.address),
        vatPayer: valid,
        valid,
        inactive: !valid,
        note: valid ? undefined : "Numărul de TVA nu este valid în VIES.",
        checkedAt: new Date().toISOString(),
      },
    };
  } catch (e) {
    console.error("[vies] lookup failed:", e instanceof Error ? e.message : "unknown");
    return { ok: false, error: "Serviciul VIES nu răspunde acum. Încearcă din nou peste câteva minute." };
  } finally {
    clearTimeout(timer);
  }
}

/** ANAF for Romanian CUIs, VIES for the rest of the EU. Caller must have checked the admin session. */
export async function fetchCompany(vatRaw: string, countryRaw?: string): Promise<CompanyLookupResult> {
  const vat = normalizeVat(vatRaw ?? "");
  if (!vat) return { ok: false, error: "Introdu CUI / numărul de TVA." };
  const country = (countryRaw ?? "").toUpperCase();
  const m = /^([A-Z]{2})(.+)$/.exec(vat);

  const foreignPrefix = m && m[1] !== "RO" ? m[1] : null;
  if (foreignPrefix) {
    const iso = ISO_BY_PREFIX[foreignPrefix] ?? foreignPrefix;
    if (!COUNTRIES[iso]) return { ok: false, error: `Prefixul „${foreignPrefix}" nu este un cod de țară cunoscut.` };
    return viesLookup(iso, m![2]);
  }
  if (country && country !== "RO" && /^\d|^[A-Z0-9]/.test(vat) && !/^RO/.test(vat)) {
    if (!COUNTRIES[country]) return { ok: false, error: "Țară necunoscută." };
    return viesLookup(country, vat);
  }

  const cui = anafCui(vat);
  if (!cui || cui === "foreign") return { ok: false, error: "CUI invalid. Folosește doar cifre, cu sau fără prefixul RO." };
  const r = await lookupAnaf(cui);
  if (!r.ok) {
    const msg = {
      invalid_cui: "CUI invalid.",
      foreign: "Număr străin: alege țara sau adaugă prefixul de țară.",
      not_found: "CUI-ul nu a fost găsit la ANAF.",
      unavailable: "Serviciul ANAF nu răspunde acum. Încearcă din nou peste câteva minute.",
    }[r.error];
    return { ok: false, error: msg };
  }
  const s = r.snapshot;
  const { city, county } = splitRoAddress(s.address);
  return {
    ok: true,
    company: {
      source: "anaf",
      vatNumber: s.vatPayer ? `RO${s.cui}` : s.cui,
      country: "RO",
      name: s.name,
      address: s.address,
      city,
      county,
      regNumber: s.regCom,
      vatPayer: s.vatPayer,
      inactive: s.inactive,
      caen: s.caen,
      status: s.registrationStatus,
      note: s.insolvencyFlag ? "Atenție: starea de înregistrare indică radiere / insolvență. Verifică manual." : s.inactive ? "Contribuabil inactiv fiscal." : undefined,
      checkedAt: s.checkedAt,
    },
  };
}
