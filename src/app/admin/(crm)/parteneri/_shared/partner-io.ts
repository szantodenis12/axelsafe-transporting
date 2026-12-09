import { revalidatePath } from "next/cache";
import { bool, clean, int, isIsoDate, num, req, rowStr, rows, str, type ActionState } from "@/lib/tms/forms";
import { COUNTRIES, CURRENCIES, PAYMENT_TERMS_MODE, type Address, type BankAccount, type Contact, type Currency, type PartnerBase, type PaymentTermsMode } from "@/lib/tms/kinds";
import type { Actor, TmsKind, TmsRecord, TmsStore } from "@/lib/tms/types";
import { normalizeVat } from "./company-lookup";

export { normalizeVat };

export type PartnerKind = "client" | "carrier" | "vendor";
export const PARTNER_ROUTE: Record<PartnerKind, string> = { client: "/admin/clienti", carrier: "/admin/transportatori", vendor: "/admin/furnizori" };
export const PARTNER_LABEL: Record<PartnerKind, string> = { client: "Client", carrier: "Transportator", vendor: "Furnizor" };

/** "RO123" and "123" are the same Romanian CUI. */
export const vatKey = (v?: string) => (v ? normalizeVat(v).replace(/^RO(?=\d)/, "") : "");

/** Strip spaces, upper-case; IBANs: basic shape check (2 letters, 2 digits, 11-30 alphanumerics). */
export const normalizeIban = (v: string) => v.toUpperCase().replace(/\s+/g, "");
export const isIbanShape = (v: string) => /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v);

export function parseAddress(fd: FormData, prefix: string): Address | undefined {
  const a = clean<Address>({
    address: str(fd, `${prefix}.address`),
    city: str(fd, `${prefix}.city`),
    county: str(fd, `${prefix}.county`),
    postalCode: str(fd, `${prefix}.postalCode`),
    country: str(fd, `${prefix}.country`),
  });
  return Object.keys(a).length ? a : undefined;
}

export function parseContacts(fd: FormData): Contact[] {
  return rows(fd, "contacts").map((r) =>
    clean<Contact>({
      name: rowStr(r, "name"),
      role: rowStr(r, "role"),
      phone: rowStr(r, "phone"),
      mobile: rowStr(r, "mobile"),
      email: rowStr(r, "email"),
      accountingEmail: rowStr(r, "accountingEmail"),
    }),
  );
}

export function parseBanks(fd: FormData, fieldErrors: Record<string, string>): BankAccount[] {
  const out: BankAccount[] = [];
  rows(fd, "banks").forEach((r, i) => {
    const iban = normalizeIban(r.iban ?? "");
    if (!iban) return;
    if (!isIbanShape(iban)) fieldErrors[`banks.${i}.iban`] = "IBAN invalid (ex. RO49AAAA1B31007593840000).";
    const cur = r.currency as Currency | undefined;
    out.push(clean<BankAccount>({ iban, bank: rowStr(r, "bank"), currency: cur && (CURRENCIES as readonly string[]).includes(cur) ? cur : undefined, swift: rowStr(r, "swift")?.toUpperCase() }));
  });
  return out;
}

const dateOrUndef = (v?: string) => (isIsoDate(v) ? v : undefined);

/** The fields every partner form posts. Optional stuff the form does not post is left undefined. */
export function parsePartnerBase(fd: FormData): { data: Omit<PartnerBase, "blocked" | "blockedReason" | "files">; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  const name = req(fd, "name");
  if (!name) fieldErrors.name = "Completează denumirea.";
  const vat = str(fd, "vatNumber");
  const vatNumber = vat ? normalizeVat(vat) : undefined;
  const address = parseAddress(fd, "address") ?? {};
  const same = bool(fd, "corrSame");
  const rating = int(fd, "rating");
  const mode = str(fd, "paymentMode") as PaymentTermsMode | undefined;
  const cur = str(fd, "currency") as Currency | undefined;
  const banks = parseBanks(fd, fieldErrors);

  let anaf: PartnerBase["anaf"];
  const rawAnaf = str(fd, "anafSnapshot");
  if (rawAnaf) {
    try {
      const j: unknown = JSON.parse(rawAnaf);
      if (j && typeof j === "object" && "checkedAt" in j && typeof (j as { checkedAt: unknown }).checkedAt === "string") {
        const o = j as Record<string, unknown>;
        anaf = clean({
          checkedAt: String(o.checkedAt),
          name: typeof o.name === "string" ? o.name : undefined,
          address: typeof o.address === "string" ? o.address : undefined,
          vatPayer: typeof o.vatPayer === "boolean" ? o.vatPayer : undefined,
          inactive: typeof o.inactive === "boolean" ? o.inactive : undefined,
          note: typeof o.note === "string" ? o.note : undefined,
        });
      }
    } catch {
      /* ignore a broken snapshot */
    }
  }

  const data = {
    name,
    vatNumber,
    regNumber: str(fd, "regNumber"),
    vatPayer: bool(fd, "vatPayer"),
    rating: rating && rating >= 1 && rating <= 5 ? (rating as 1 | 2 | 3 | 4 | 5) : undefined,
    source: str(fd, "source"),
    notes: str(fd, "notes"),
    address: address.country && COUNTRIES[address.country] ? address : { ...address, country: address.country || "RO" },
    correspondence: same ? undefined : parseAddress(fd, "corr"),
    paymentTermDays: int(fd, "paymentTermDays"),
    vatRate: num(fd, "vatRate"),
    currency: cur && (CURRENCIES as readonly string[]).includes(cur) ? cur : undefined,
    paymentMode: mode && mode in PAYMENT_TERMS_MODE ? mode : undefined,
    contractNumber: str(fd, "contractNumber"),
    contractExpiry: dateOrUndef(str(fd, "contractExpiry")),
    contacts: parseContacts(fd),
    banks,
    anaf,
  };
  if (data.contacts.some((c) => c.email && !/^\S+@\S+\.\S+$/.test(c.email))) fieldErrors.contacts = "Un e-mail de contact nu este valid.";
  return { data, fieldErrors };
}

/** Another (non-archived) partner of the same kind with the same VAT number. */
export async function findDuplicate(store: TmsStore, kind: PartnerKind, vat: string | undefined, exceptId?: string): Promise<TmsRecord<PartnerBase> | null> {
  const k = vatKey(vat);
  if (!k) return null;
  const list = await store.all<PartnerBase>(kind);
  return list.find((r) => r.id !== exceptId && vatKey(r.data.vatNumber) === k) ?? null;
}

/**
 * Shared create / update for client, carrier and vendor.
 * `extra` parses the kind-specific fields; they are merged on top of the common ones.
 */
export async function savePartnerRecord<T extends PartnerBase>(args: {
  store: TmsStore;
  actor: Actor;
  kind: PartnerKind;
  fd: FormData;
  extra: (fd: FormData, fieldErrors: Record<string, string>) => Partial<T>;
}): Promise<ActionState> {
  const { store, actor, kind, fd } = args;
  const id = str(fd, "id");
  const { data: base, fieldErrors } = parsePartnerBase(fd);
  const extra = args.extra(fd, fieldErrors);
  const dup = await findDuplicate(store, kind, base.vatNumber, id);
  if (dup) {
    fieldErrors.vatNumber = `Există deja ${kind === "client" ? "un client" : kind === "carrier" ? "un transportator" : "un furnizor"} cu acest CUI: ${dup.title ?? dup.data.name}.`;
    fieldErrors._dupHref = `${PARTNER_ROUTE[kind]}/${dup.id}`;
  }
  if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

  const route = PARTNER_ROUTE[kind];
  const data = { ...base, ...extra } as T;
  if (id) {
    const cur = await store.get<T>(id);
    if (!cur || cur.kind !== (kind as TmsKind)) return { error: "Înregistrarea nu mai există." };
    // shallow merge: keeps blocked / files, removes keys set to undefined
    await store.update<T>(id, { title: base.name, data }, actor);
    revalidatePath(route);
    revalidatePath(`${route}/${id}`);
    return { ok: true, message: "Modificările au fost salvate.", redirectTo: `${route}/${id}` };
  }
  const rec = await store.insert<T>(kind, { title: base.name, data: clean(data as Record<string, unknown>) as T }, actor);
  revalidatePath(route);
  return { ok: true, message: `${PARTNER_LABEL[kind]} adăugat.`, redirectTo: `${route}/${rec.id}` };
}

/** Prefill values from the query string (used by the Verificare page buttons). */
export type Prefill = { name?: string; vatNumber?: string; regNumber?: string; vatPayer?: boolean; address?: Address };
export function prefillFrom(sp: Record<string, string | string[] | undefined>): Prefill | undefined {
  const g = (k: string) => {
    const v = sp[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    return s ? s.slice(0, 300) : undefined;
  };
  const vat = g("vat");
  const name = g("name");
  if (!vat && !name) return undefined;
  return {
    name,
    vatNumber: vat ? normalizeVat(vat) : undefined,
    regNumber: g("reg"),
    vatPayer: g("vatPayer") === "1",
    address: clean<Address>({ address: g("address"), city: g("city"), county: g("county"), country: g("country") }),
  };
}

