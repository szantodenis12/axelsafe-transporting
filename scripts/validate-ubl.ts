/**
 * Builds a varied sample of e-Factura XMLs from the demo dataset and checks each at the public ANAF validator.
 * Run: npx tsx scripts/validate-ubl.ts [--dump]   (max 1 request / second; --dump writes XMLs to ./tmp-ubl)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildInvoiceUbl } from "../src/lib/anaf/ubl";
import { DEFAULT_COMPANY } from "../src/lib/tms/settings";
import type { ClientData, CompanySettings, InvoiceData, InvoiceLine } from "../src/lib/tms/kinds";
import type { TmsRecord } from "../src/lib/tms/types";

const demo = JSON.parse(readFileSync(join(__dirname, "../src/lib/tms/demo-data.json"), "utf8")) as { records: TmsRecord<Record<string, unknown>>[] };
const invoices = demo.records.filter((r) => r.kind === "invoice") as TmsRecord<InvoiceData>[];
// The demo CUIs (RO00000001…) fail ANAF's CUI checksum, so swap in checksum-valid ones for the RO clients.
const VALID_CUI: Record<string, string> = { RO00000001: "RO2816464", RO00000002: "RO15991149", RO00000003: "RO14399840" };
const clients = (demo.records.filter((r) => r.kind === "client") as TmsRecord<ClientData>[]).map((c) => ({ ...c, data: { ...c.data, vatNumber: VALID_CUI[c.data.vatNumber ?? ""] ?? c.data.vatNumber } }));

const company: CompanySettings = { ...DEFAULT_COMPANY, banks: [{ iban: "RO49AAAA1B31007593840000", bank: "Banca Demo", currency: "RON" }] };
const clientOf = (inv: TmsRecord<InvoiceData>) => clients.find((c) => c.id === inv.data.partnerId) ?? null;
const byNumber = (n: string) => invoices.find((i) => i.number === n)!;
const withClient = (c: TmsRecord<ClientData>, patch: Partial<ClientData>): TmsRecord<ClientData> => ({ ...c, data: { ...c.data, ...patch, address: { ...c.data.address, ...(patch.address ?? {}) } } });

type Sample = { name: string; inv: TmsRecord<InvoiceData>; client: TmsRecord<ClientData> | null; original?: TmsRecord<InvoiceData> };
const variant = (base: TmsRecord<InvoiceData>, number: string, patch: Partial<InvoiceData>): TmsRecord<InvoiceData> => ({ ...base, number, data: { ...base.data, ...patch } });
const line2: InvoiceLine = { service: "Asigurare marfă", unit: "bucată", quantity: 2, price: 33.33, vatKey: "S21" };

const ro = byNumber("AXL-0407");
const hu = byNumber("AXL-0410");
const de = byNumber("AXL-0411");
const it = byNumber("AXL-0412");
const samples: Sample[] = [
  { name: "RO S21 EUR+curs", inv: ro, client: clientOf(ro) },
  { name: "RO S21 în RON", inv: variant(ro, "T-RON-18", { currency: "RON", exchangeRate: undefined }), client: clientOf(ro) },
  { name: "RO București sector 3, județ", inv: ro, client: withClient(clientOf(ro)!, { address: { city: "Sector 3", county: "București" } }) },
  { name: "RO S21 mai multe linii (S21+S11, unități)", inv: variant(ro, "T-MULTI-18", { lines: [...ro.data.lines, line2, { ...line2, service: "Taxă drum", vatKey: "S11", unit: "kilometru", quantity: 12.5, price: 0.37 }, { ...line2, service: "Staționare", unit: "oră", quantity: 3, price: 17.77 }] }), client: clientOf(ro) },
  { name: "RO S21 discount 10%", inv: variant(ro, "T-DISC-22", { discount: { mode: "percent", value: 10 }, lines: [...ro.data.lines, line2] }), client: clientOf(ro) },
  { name: "RO discount fix, 2 cote", inv: variant(ro, "T-DISCF-74", { discount: { mode: "fixed", value: 33.33 }, lines: [...ro.data.lines, { ...line2, vatKey: "S11" }] }), client: clientOf(ro) },
  { name: "HU K intracomunitar", inv: hu, client: clientOf(hu) },
  { name: "DE K", inv: de, client: clientOf(de) },
  { name: "IT AE taxare inversă", inv: variant(it, "T-AE-51", { lines: it.data.lines.map((l) => ({ ...l, vatKey: "AE" as const })) }), client: clientOf(it) },
  { name: "US G export cu VAT", inv: variant(it, "T-G1-73", { lines: it.data.lines.map((l) => ({ ...l, vatKey: "G" as const })) }), client: withClient(clientOf(it)!, { vatNumber: "US123456789", address: { country: "US", city: "New York" } }) },
  { name: "TR G export fără CUI (extern)", inv: variant(it, "T-G2-74", { lines: it.data.lines.map((l) => ({ ...l, vatKey: "G" as const })) }), client: withClient(clientOf(it)!, { vatNumber: "", address: { country: "TR", city: "Istanbul" } }) },
  { name: "RO E scutit + Z", inv: variant(ro, "T-E-10", { lines: [{ ...line2, vatKey: "E" }, { ...line2, service: "Zero", vatKey: "Z" }, ...ro.data.lines] }), client: clientOf(ro) },
  { name: "RO O neimpozabil", inv: variant(ro, "T-O-20", { lines: [{ ...line2, vatKey: "O" }] }), client: clientOf(ro) },
  { name: "Storno RO (cantități negative)", inv: variant(ro, "AXL-0901", { docType: "storno", stornoOf: ro.id, lines: ro.data.lines.map((l) => ({ ...l, quantity: -l.quantity })) }), client: clientOf(ro), original: ro },
  { name: "Storno HU K cu discount", inv: variant(hu, "AXL-0902", { docType: "storno", stornoOf: hu.id, discount: { mode: "percent", value: 5 }, lines: [...hu.data.lines, line2].map((l) => ({ ...l, quantity: -l.quantity, vatKey: "K" as const })) }), client: clientOf(hu), original: hu },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const dump = process.argv.includes("--dump");
  if (dump) mkdirSync("tmp-ubl", { recursive: true });
  let bad = 0;
  for (const s of samples) {
    const { xml, validator, extern } = buildInvoiceUbl({ invoice: s.inv, company, client: s.client, original: s.original });
    if (dump) writeFileSync(join("tmp-ubl", `${s.inv.number}.xml`), xml);
    const res = await fetch(`https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/${validator}`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: xml });
    const text = await res.text();
    let stare = `HTTP ${res.status}`;
    let msgs: string[] = [text.slice(0, 400)];
    try {
      const j = JSON.parse(text) as { stare?: string; Messages?: { message?: string }[] };
      stare = j.stare ?? stare;
      msgs = (j.Messages ?? []).map((m) => m.message ?? "");
    } catch { /* keep raw */ }
    // Public validator limitation: it insists the buyer is a Romanian CUI (ERRIdentif). On upload this is bypassed with extern=DA.
    const identOnly = extern && stare !== "ok" && msgs.length > 0 && msgs.every((m) => m.includes("ERRIdentif") && /cumparator/i.test(m));
    if (stare !== "ok" && !identOnly) bad++;
    console.log(`[${identOnly ? "ok*" : stare}] ${s.name} (${s.inv.number}, ${validator}${extern ? ", extern" : ""})`);
    for (const m of msgs) console.log(`    - ${m}`);
    await sleep(1100);
  }
  console.log(bad ? `\n${bad}/${samples.length} cu erori` : `\nToate ${samples.length} OK`);
}
void main();
