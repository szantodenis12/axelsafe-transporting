"use server";

import { revalidatePath } from "next/cache";
import { tms } from "@/lib/tms/store";
import { bool, clean, guard, int, req, rows, rowStr, str, type ActionState } from "@/lib/tms/forms";
import { CURRENCIES, VAT_CODES, type Address, type BankAccount, type CompanySettings, type Currency, type VatKey } from "@/lib/tms/kinds";
import { DEFAULT_COMPANY, saveSetting } from "@/lib/tms/settings";
import { anafCui, lookupAnaf } from "@/lib/admin/anaf";

const MAX_IMAGE = 900 * 1024; // server actions accept ~1 MB bodies
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export type AnafFill = { ok: true; name: string; address: string; regCom?: string; vatPayer: boolean; inactive: boolean; note?: string } | { ok: false; error: string };

/** "Preluare date ANAF": looks up the CUI typed in the form (no write). */
export async function lookupCompanyAnaf(vat: string): Promise<AnafFill> {
  await tms();
  const cui = anafCui(vat ?? "");
  if (!cui) return { ok: false, error: "CUI invalid." };
  if (cui === "foreign") return { ok: false, error: "Preluarea ANAF funcționează doar pentru CUI românesc." };
  const res = await lookupAnaf(cui);
  if (!res.ok) {
    const msg = { invalid_cui: "CUI invalid.", foreign: "CUI străin.", not_found: "CUI-ul nu a fost găsit la ANAF.", unavailable: "ANAF nu răspunde acum. Încearcă din nou." }[res.error];
    return { ok: false, error: msg };
  }
  const s = res.snapshot;
  return {
    ok: true,
    name: s.name,
    address: s.address,
    regCom: s.regCom,
    vatPayer: s.vatPayer,
    inactive: s.inactive,
    note: s.inactive ? "Atenție: firma figurează inactivă la ANAF." : undefined,
  };
}

function addr(r: Record<string, string>): Address {
  return clean<Address>({ address: rowStr(r, "address"), city: rowStr(r, "city"), county: rowStr(r, "county"), postalCode: rowStr(r, "postalCode"), country: rowStr(r, "country") ?? "RO" });
}

async function companyRecordId(store: Awaited<ReturnType<typeof tms>>["store"], actor: Awaited<ReturnType<typeof tms>>["actor"], data: CompanySettings) {
  let { rows: found } = await store.list("setting", { where: { key: "company" }, limit: 1, archived: "all" });
  if (!found[0]) {
    await saveSetting(store, "company", data as unknown as Record<string, unknown>, actor);
    found = (await store.list("setting", { where: { key: "company" }, limit: 1, archived: "all" })).rows;
  }
  return found[0].id;
}

async function maybeUpload(store: Awaited<ReturnType<typeof tms>>["store"], recordId: string, fd: FormData, field: "logo" | "stamp", current?: string): Promise<{ path?: string; error?: string }> {
  const remove = bool(fd, `${field}Remove`);
  const f = fd.get(field);
  if (f instanceof File && f.size > 0) {
    if (!IMAGE_TYPES.includes(f.type)) return { error: "Imaginea trebuie să fie PNG, JPG sau WebP." };
    if (f.size > MAX_IMAGE) return { error: "Imaginea este prea mare (maxim 900 KB)." };
    const path = await store.uploadFile(recordId, { name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) });
    if (current) await store.deleteFile(current).catch(() => undefined);
    return { path };
  }
  if (remove && current) {
    await store.deleteFile(current).catch(() => undefined);
    return { path: undefined };
  }
  return { path: current };
}

export async function saveCompany(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const { store, actor } = await tms();
    const name = req(fd, "name");
    const vatNumber = req(fd, "vatNumber");
    const fieldErrors: Record<string, string> = {};
    if (!name) fieldErrors.name = "Completează denumirea.";
    if (!vatNumber) fieldErrors.vatNumber = "Completează CUI-ul.";
    if (!req(fd, "address.address")) fieldErrors["address.address"] = "Completează adresa.";
    if (!req(fd, "address.city")) fieldErrors["address.city"] = "Completează localitatea.";
    const color = str(fd, "invoiceColor");
    if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) fieldErrors.invoiceColor = "Culoare invalidă (ex. #1f4e79).";
    if (Object.keys(fieldErrors).length) return { error: "Verifică câmpurile marcate.", fieldErrors };

    const banks: BankAccount[] = rows(fd, "banks")
      .filter((r) => rowStr(r, "iban"))
      .map((r) => clean<BankAccount>({ iban: (rowStr(r, "iban") ?? "").replace(/\s+/g, "").toUpperCase(), bank: rowStr(r, "bank"), currency: CURRENCIES.includes(r.currency as Currency) ? (r.currency as Currency) : undefined, swift: rowStr(r, "swift")?.toUpperCase() }));
    const branches = rows(fd, "branches")
      .filter((r) => rowStr(r, "name") || rowStr(r, "address"))
      .map((r) => ({ name: rowStr(r, "name") ?? "Sucursală", ...addr(r) }));

    const vatKey = str(fd, "defaultVatKey");
    const draft: CompanySettings = clean<CompanySettings>({
      name,
      vatNumber,
      regNumber: str(fd, "regNumber"),
      shareCapital: str(fd, "shareCapital"),
      vatOnCollection: bool(fd, "vatOnCollection"),
      address: addr({ address: req(fd, "address.address"), city: req(fd, "address.city"), county: req(fd, "address.county"), postalCode: req(fd, "address.postalCode"), country: req(fd, "address.country") }),
      correspondence: str(fd, "correspondence.address") || str(fd, "correspondence.city") ? addr({ address: str(fd, "correspondence.address") ?? "", city: str(fd, "correspondence.city") ?? "", county: str(fd, "correspondence.county") ?? "", postalCode: str(fd, "correspondence.postalCode") ?? "", country: str(fd, "correspondence.country") ?? "" }) : undefined,
      contactPerson: str(fd, "contactPerson"),
      contactPhone: str(fd, "contactPhone"),
      branches,
      email: str(fd, "email"),
      phone: str(fd, "phone"),
      website: str(fd, "website"),
      banks,
      logoPath: str(fd, "logoPath"),
      stampPath: str(fd, "stampPath"),
      invoiceNotes: str(fd, "invoiceNotes"),
      invoiceColor: color,
      defaultVatKey: VAT_CODES.some((v) => v.key === vatKey) ? (vatKey as VatKey) : DEFAULT_COMPANY.defaultVatKey,
      defaultPaymentTermDays: int(fd, "defaultPaymentTermDays") ?? 30,
    });

    const id = await companyRecordId(store, actor, draft);
    const logo = await maybeUpload(store, id, fd, "logo", draft.logoPath);
    if (logo.error) return { error: logo.error, fieldErrors: { logo: logo.error } };
    const stamp = await maybeUpload(store, id, fd, "stamp", draft.stampPath);
    if (stamp.error) return { error: stamp.error, fieldErrors: { stamp: stamp.error } };
    draft.logoPath = logo.path;
    draft.stampPath = stamp.path;
    await saveSetting(store, "company", clean(draft) as unknown as Record<string, unknown>, actor);
    revalidatePath("/admin/setari");
    return { ok: true, message: "Datele companiei au fost salvate." };
  });
}
