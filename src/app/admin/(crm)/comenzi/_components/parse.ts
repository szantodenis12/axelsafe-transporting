/** FormData -> Cargo[] / Stop[] / PartyTerms (+ validation). Used by order, quote and CMR actions. */
import { CURRENCIES, PAY_BY, PAYMENT_TERMS_MODE, RATE_MODES, type Cargo, type Currency, type PartyTerms, type PayBy, type PaymentTermsMode, type RateMode, type Stop } from "@/lib/tms/kinds";
import { clean, isIsoDate, parseNumber, rowBool, rowNum, rowStr, str, num, int, type ActionState } from "@/lib/tms/forms";

type Row = Record<string, string>;

/** Like forms.rows() but keeps the original index (for field errors) and lets the caller decide what is "blank". */
export function indexedRows(fd: FormData, prefix: string): { i: number; r: Row }[] {
  const map = new Map<number, Row>();
  const p = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${p}\\.(\\d+)\\.(.+)$`);
  for (const [key, value] of fd.entries()) {
    const m = re.exec(key);
    if (!m || typeof value !== "string") continue;
    const row = map.get(Number(m[1])) ?? {};
    row[m[2]] = value.trim();
    map.set(Number(m[1]), row);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([i, r]) => ({ i, r }));
}

export function parseCargo(fd: FormData): Cargo[] {
  return indexedRows(fd, "cargo")
    .map(({ r }) => r)
    .filter((r) => r.description || r.weightKg || r.quantity || r.reference || r.volumeM3 || r.ldm)
    .map((r) =>
      clean<Cargo>({
        load: r.load === "LTL" ? "LTL" : "FTL",
        type: rowStr(r, "type"),
        packaging: rowStr(r, "packaging"),
        quantity: rowNum(r, "quantity"),
        weightKg: rowNum(r, "weightKg"),
        length: rowNum(r, "length"),
        width: rowNum(r, "width"),
        height: rowNum(r, "height"),
        volumeM3: rowNum(r, "volumeM3"),
        ldm: rowNum(r, "ldm"),
        ramp: rowBool(r, "ramp"),
        palletExchange: rowBool(r, "palletExchange"),
        adrClass: rowStr(r, "adrClass"),
        reference: rowStr(r, "reference"),
        description: rowStr(r, "description"),
      }),
    );
}

export type ParsedStops = { stops: Stop[]; save: boolean[]; fieldErrors: Record<string, string> };

/** Reads `load.N.*` and `unload.N.*`. Stops are returned loads first, then unloads. */
export function parseStops(fd: FormData): ParsedStops {
  const stops: Stop[] = [];
  const save: boolean[] = [];
  const fieldErrors: Record<string, string> = {};
  for (const kind of ["load", "unload"] as const) {
    let valid = 0;
    let firstIndex: number | undefined;
    for (const { i, r } of indexedRows(fd, kind)) {
      const touched = r.city || r.address || r.company || r.date || r.reference || r.postalCode;
      if (!touched) continue;
      firstIndex ??= i;
      if (!r.city) fieldErrors[`${kind}.${i}.city`] = "Completează localitatea.";
      if (!r.country) fieldErrors[`${kind}.${i}.country`] = "Alege țara.";
      if (r.date && !isIsoDate(r.date)) fieldErrors[`${kind}.${i}.date`] = "Dată invalidă.";
      if (r.city && r.country) valid++;
      stops.push(
        clean<Stop>({
          kind,
          date: rowStr(r, "date"),
          time: rowStr(r, "time"),
          dateTo: rowStr(r, "dateTo"),
          timeTo: rowStr(r, "timeTo"),
          reference: rowStr(r, "reference"),
          locationId: rowStr(r, "locationId"),
          company: rowStr(r, "company"),
          address: r.address ?? "",
          city: r.city ?? "",
          postalCode: rowStr(r, "postalCode"),
          country: r.country ?? "",
          contact: rowStr(r, "contact"),
          gps: rowStr(r, "gps"),
          notes: rowStr(r, "notes"),
          customsId: rowStr(r, "customsId"),
          doneAt: rowStr(r, "doneAt"),
        }),
      );
      save.push(rowBool(r, "saveLocation"));
    }
    if (!valid && !Object.keys(fieldErrors).some((k) => k.startsWith(`${kind}.`))) {
      fieldErrors[`${kind}.${firstIndex ?? 0}.city`] = kind === "load" ? "Adaugă cel puțin o încărcare (localitate și țară)." : "Adaugă cel puțin o descărcare (localitate și țară).";
    }
  }
  return { stops, save, fieldErrors };
}

const oneOf = <T extends string>(v: string | undefined, allowed: readonly T[]): T | undefined => (v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined);

/** `client.*` / `carrier.*` form block -> PartyTerms. */
export function parseTerms(fd: FormData, p: "client" | "carrier"): PartyTerms {
  return clean<PartyTerms>({
    partnerId: str(fd, `${p}.partnerId`),
    contactName: str(fd, `${p}.contactName`),
    rateMode: oneOf<RateMode>(str(fd, `${p}.rateMode`), Object.keys(RATE_MODES) as RateMode[]) ?? "standard",
    price: num(fd, `${p}.price`),
    currency: oneOf<Currency>(str(fd, `${p}.currency`), CURRENCIES) ?? "EUR",
    vatRate: num(fd, `${p}.vatRate`) ?? 21,
    paymentTermDays: int(fd, `${p}.paymentTermDays`) ?? 30,
    paymentMode: oneOf<PaymentTermsMode>(str(fd, `${p}.paymentMode`), Object.keys(PAYMENT_TERMS_MODE) as PaymentTermsMode[]),
    payBy: oneOf<PayBy>(str(fd, `${p}.payBy`), Object.keys(PAY_BY) as PayBy[]),
    priceInfo: str(fd, `${p}.priceInfo`),
    extraInfo: str(fd, `${p}.extraInfo`),
  });
}

export const fail = (fieldErrors: Record<string, string>): ActionState => ({ error: "Verifică câmpurile marcate.", fieldErrors });

/** "12.5 t" / "24000 kg" / "24.000" -> kg number (best effort, for site leads). */
export function weightFromText(v?: string): number | undefined {
  if (!v) return undefined;
  const m = /([\d.,]+)\s*(t|tone|tona|tonă)?/i.exec(v);
  if (!m) return undefined;
  const n = parseNumber(m[1]);
  if (n == null) return undefined;
  return m[2] ? n * 1000 : n;
}
