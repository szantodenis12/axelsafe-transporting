/**
 * Fills the LOCAL TMS store (.data/tms.json) with realistic but fictitious demo data, so the whole admin platform can be reviewed.
 *
 *   TMS_DRIVER=local npx tsx scripts/seed-tms.ts [--reset]
 *   npx tsx scripts/seed-tms.ts --local [--reset]
 *
 * Refuses to run without TMS_DRIVER=local or --local. It imports the local file driver directly and NEVER touches Supabase.
 * --reset deletes .data/tms.json first (otherwise the demo data is added to what is already there).
 */
import { rm } from "node:fs/promises";
import path from "node:path";
import { LocalTmsStore } from "../src/lib/tms/drivers/local";
import {
  addDays,
  invoiceTotals,
  round2,
  simpleTotals,
  today,
  type Cargo,
  type CarrierData,
  type CarrierInvoiceData,
  type ClientData,
  type CustomsData,
  type DatedAlert,
  type DriverData,
  type ExpenseData,
  type IncidentData,
  type InvoiceData,
  type LocationData,
  type OrderData,
  type OrderStatus,
  type PaymentData,
  type QuoteData,
  type Stop,
  type TaskData,
  type TransportType,
  type VehicleData,
  type VendorData,
  type VendorInvoiceData,
  type EfacturaStatus,
  type Currency,
} from "../src/lib/tms/kinds";
import { DEFAULT_SERIES } from "../src/lib/tms/settings";
import type { Actor, TmsKind, TmsRecord } from "../src/lib/tms/types";

const args = process.argv.slice(2);
if (process.env.TMS_DRIVER !== "local" && !args.includes("--local")) {
  console.error("Refuz să rulez: seed-ul scrie doar în .data/tms.json. Folosește TMS_DRIVER=local sau --local.");
  process.exit(1);
}

/* ───────── helpers ───────── */

let seed = 20261203;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const letters = (n: number) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPRSTUVXZ"[int(0, 20)]).join("");
const TODAY = today();
const day = (offset: number) => addDays(TODAY, offset);
const actor: Actor = { id: null, name: "Demo" };
const counterKey = (doc: string, name: string) => `${doc}:${name}`;

const store = new LocalTmsStore();
const created: Partial<Record<TmsKind, number>> = {};

async function ins<T extends object>(kind: TmsKind, input: { title?: string; number?: string; status?: string; data: T }): Promise<TmsRecord<T>> {
  created[kind] = (created[kind] ?? 0) + 1;
  return store.insert<T>(kind, input, actor);
}

/* ───────── reference data ───────── */

type Loc = { company: string; address: string; city: string; postalCode: string; country: string; gps: string };
const LOCS: Loc[] = [
  { company: "Demo Depozit Cluj", address: "Str. Fabricii 12", city: "Cluj-Napoca", postalCode: "400632", country: "RO", gps: "46.7712, 23.6236" },
  { company: "Demo Parc Logistic Chiajna", address: "Calea Giulești 220", city: "Chiajna", postalCode: "077040", country: "RO", gps: "44.4560, 25.9970" },
  { company: "Demo Hub Timișoara", address: "Str. Industriei 5", city: "Timișoara", postalCode: "300001", country: "RO", gps: "45.7489, 21.2087" },
  { company: "Demo Fabrică Oradea", address: "Str. Borșului 40", city: "Oradea", postalCode: "410001", country: "RO", gps: "47.0465, 21.9189" },
  { company: "Demo Centru Sibiu", address: "Șoseaua Alba Iulia 10", city: "Sibiu", postalCode: "550052", country: "RO", gps: "45.7983, 24.1256" },
  { company: "Demo Magazin Târgu Mureș", address: "Str. Gheorghe Doja 90", city: "Târgu Mureș", postalCode: "540001", country: "RO", gps: "46.5456, 24.5625" },
  { company: "Demo Terminal Constanța", address: "Port Constanța, Dana 34", city: "Constanța", postalCode: "900900", country: "RO", gps: "44.1598, 28.6348" },
  { company: "Demo Logistics Budapest", address: "Gyömrői út 100", city: "Budapest", postalCode: "1103", country: "HU", gps: "47.4979, 19.0402" },
  { company: "Demo Raktár Győr", address: "Fehérvári út 8", city: "Győr", postalCode: "9024", country: "HU", gps: "47.6875, 17.6504" },
  { company: "Demo Depó Szeged", address: "Kiskundorozsmai út 3", city: "Szeged", postalCode: "6791", country: "HU", gps: "46.2530, 20.1414" },
  { company: "Demo Lager Wien", address: "Laxenburger Str. 21", city: "Wien", postalCode: "1100", country: "AT", gps: "48.2082, 16.3738" },
  { company: "Demo Logistik Linz", address: "Hafenstraße 14", city: "Linz", postalCode: "4020", country: "AT", gps: "48.3069, 14.2858" },
  { company: "Demo Zentrum Salzburg", address: "Gewerbestraße 2", city: "Salzburg", postalCode: "5020", country: "AT", gps: "47.8095, 13.0550" },
  { company: "Demo Werk München", address: "Industriestraße 33", city: "München", postalCode: "80939", country: "DE", gps: "48.1351, 11.5820" },
  { company: "Demo Lager Stuttgart", address: "Hafenstraße 50", city: "Stuttgart", postalCode: "70329", country: "DE", gps: "48.7758, 9.1829" },
  { company: "Demo Hafen Hamburg", address: "Kaiser-Wilhelm-Straße 9", city: "Hamburg", postalCode: "20457", country: "DE", gps: "53.5511, 9.9937" },
  { company: "Demo Verteilzentrum Köln", address: "Ostmerheimer Str. 77", city: "Köln", postalCode: "51109", country: "DE", gps: "50.9375, 6.9603" },
  { company: "Demo Magazzino Milano", address: "Via dei Missaglia 97", city: "Milano", postalCode: "20142", country: "IT", gps: "45.4642, 9.1900" },
  { company: "Demo Interporto Verona", address: "Quadrante Europa 5", city: "Verona", postalCode: "37135", country: "IT", gps: "45.4384, 10.9916" },
  { company: "Demo Centro Bologna", address: "Via Larga 30", city: "Bologna", postalCode: "40138", country: "IT", gps: "44.4949, 11.3426" },
  { company: "Demo Almacén Barcelona", address: "Carrer de la Foneria 12", city: "Barcelona", postalCode: "08038", country: "ES", gps: "41.3851, 2.1734" },
  { company: "Demo Logística Valencia", address: "Av. del Puerto 120", city: "Valencia", postalCode: "46023", country: "ES", gps: "39.4699, -0.3763" },
  { company: "Demo Plataforma Zaragoza", address: "Pol. PLAZA, calle 4", city: "Zaragoza", postalCode: "50197", country: "ES", gps: "41.6488, -0.8891" },
  { company: "Demo Entrepôt Lyon", address: "Rue Challemel Lacour 24", city: "Lyon", postalCode: "69007", country: "FR", gps: "45.7640, 4.8357" },
  { company: "Demo Plateforme Paris", address: "Rue de la Gare 3", city: "Gennevilliers", postalCode: "92230", country: "FR", gps: "48.9333, 2.2994" },
];
const RO_LOCS = LOCS.filter((l) => l.country === "RO");
const EU_LOCS = LOCS.filter((l) => l.country !== "RO");

const stopOf = (l: Loc, kind: "load" | "unload", date: string, time: string): Stop => ({ kind, date, time, company: l.company, address: l.address, city: l.city, postalCode: l.postalCode, country: l.country, gps: l.gps });

const CLIENTS = [
  { name: "Demo Logistic SRL", vat: "RO00000001", country: "RO", city: "Cluj-Napoca", term: 30, mail: "contabilitate@demo-logistic.example" },
  { name: "Test Agro Export SA", vat: "RO00000002", country: "RO", city: "Oradea", term: 45, mail: "facturi@test-agro.example" },
  { name: "Exemplu Mobila SRL", vat: "RO00000003", country: "RO", city: "Sibiu", term: 30, mail: "office@exemplu-mobila.example" },
  { name: "Demo Spedition Kft.", vat: "HU00000001", country: "HU", city: "Budapest", term: 60, mail: "accounting@demo-spedition.example" },
  { name: "Beispiel Handels GmbH", vat: "DE000000001", country: "DE", city: "München", term: 30, mail: "buchhaltung@beispiel-handels.example" },
  { name: "Esempio Trasporti S.r.l.", vat: "IT00000000001", country: "IT", city: "Verona", term: 45, mail: "amministrazione@esempio-trasporti.example" },
];

const CARRIERS = [
  { name: "Demo Trans Europa SRL", vat: "RO00000011", country: "RO", city: "Arad" },
  { name: "Test Cargo Mureș SRL", vat: "RO00000012", country: "RO", city: "Târgu Mureș" },
  { name: "Exemplu Camioane SRL", vat: "RO00000013", country: "RO", city: "Timișoara" },
  { name: "Demo Road Cargo SRL", vat: "RO00000014", country: "RO", city: "Brașov" },
  { name: "Test Frigo Trans SRL", vat: "RO00000015", country: "RO", city: "Cluj-Napoca" },
  { name: "Demo Fuvar Kft.", vat: "HU00000011", country: "HU", city: "Szeged" },
  { name: "Beispiel Spedition GmbH", vat: "DE000000011", country: "DE", city: "Stuttgart" },
  { name: "Esempio Autotrasporti S.r.l.", vat: "IT00000000011", country: "IT", city: "Bologna" },
  { name: "Ejemplo Transportes S.L.", vat: "ES00000011", country: "ES", city: "Zaragoza" },
  { name: "Demo Bulk Trans SRL", vat: "RO00000016", country: "RO", city: "Constanța" },
];

const SERIES_BY_TYPE: Partial<Record<TransportType, string>> = { road_forwarding: "AXL", road_own_fleet: "AXLP", road_subcontractor: "AXLS" };

const dateAlert = (type: string, expiryOffset: number, daysBefore = 30): DatedAlert => ({ id: `a${Math.abs(expiryOffset)}${type.length}${int(10, 99)}`, type, expiry: day(expiryOffset), daysBefore });

/* ───────── main ───────── */

async function main() {
  const file = path.join(process.cwd(), ".data", "tms.json");
  if (args.includes("--reset")) {
    await rm(file, { force: true });
    console.log(`Șters: ${file}`);
  }

  // Series + counters (continue after the numbers Quick Cargo reached; the seed then advances them).
  await store.insert("setting", { title: "series", data: { key: "series", list: DEFAULT_SERIES } }, actor);
  created.setting = (created.setting ?? 0) + 1;
  const setC = (doc: string, name: string, nextValue: number, pad = 0) => store.setCounter({ series: counterKey(doc, name), prefix: `${name}-`, nextValue, pad });
  await setC("order", "AXL", 10);
  await setC("order", "AXLP", 3);
  await setC("order", "AXLS", 2);
  await setC("invoice", "AXL", 407, 4);
  await setC("quote", "COT", 1, 3);
  await setC("receipt", "AXLC", 1, 4);
  await setC("proforma", "AXLPF", 1, 4);
  await setC("cmr", "CMR", 1, 4);
  await setC("debit_note", "AXLND", 1, 4);

  // Locations + customs
  for (const l of LOCS) {
    await ins<LocationData>("location", { title: `${l.company} — ${l.city}`, data: { ...l, contact: "Persoană Demo", phone: "+40 700 000 000", hours: "L–V 07:00–16:00" } });
  }
  const customs: CustomsData[] = [
    { name: "Vama Nădlac II", address: "DN7, Nădlac", city: "Nădlac", postalCode: "315500", country: "RO", phone: "+40 257 000 000", schedule: "Non-stop", code: "ROCT0001" },
    { name: "Vama Giurgiu", address: "Podul Prieteniei, Giurgiu", city: "Giurgiu", postalCode: "080000", country: "RO", phone: "+40 246 000 000", schedule: "Non-stop", code: "ROCT0002" },
  ];
  for (const c of customs) await ins<CustomsData>("customs", { title: c.name, data: c });

  // Clients
  const clientRecs: TmsRecord<ClientData>[] = [];
  for (const c of CLIENTS) {
    clientRecs.push(
      await ins<ClientData>("client", {
        title: c.name,
        data: {
          name: c.name,
          vatNumber: c.vat,
          regNumber: c.country === "RO" ? "J00/000/2020" : undefined,
          vatPayer: true,
          rating: pick([3, 4, 5] as const),
          address: { address: "Str. Exemplu 1", city: c.city, postalCode: "000000", country: c.country },
          paymentTermDays: c.term,
          vatRate: c.country === "RO" ? 21 : 0,
          currency: "EUR",
          paymentMode: "invoicing",
          contacts: [{ name: "Contact Demo", role: "Logistică", phone: "+40 700 000 001", email: `logistica@${c.mail.split("@")[1]}`, accountingEmail: c.mail }],
          banks: [{ iban: "RO00DEMO0000000000000001", bank: "Banca Demo", currency: "EUR" }],
          notifyOrderStatus: true,
          notifyInvoice: true,
        },
      }),
    );
  }

  // Carriers: own company first
  const own = await ins<CarrierData>("carrier", {
    title: "AXEL SAFE TRANSPORTING (flotă proprie)",
    data: { name: "AXEL SAFE TRANSPORTING (flotă proprie)", vatNumber: "RO00000000", isOwnCompany: true, vatPayer: true, address: { address: "Str. Demo 1", city: "Târgu Mureș", country: "RO" }, contacts: [], banks: [], fleetTypes: ["40 tone Standard", "40 tone Mega"], countries: ["RO", "HU", "AT", "DE", "IT"] },
  });
  const carrierRecs: TmsRecord<CarrierData>[] = [];
  const insuranceOffsets = [200, 120, 18, 90, -5, 300, 150, 60, 25, 220];
  for (let i = 0; i < CARRIERS.length; i++) {
    const c = CARRIERS[i];
    carrierRecs.push(
      await ins<CarrierData>("carrier", {
        title: c.name,
        data: {
          name: c.name,
          vatNumber: c.vat,
          vatPayer: true,
          rating: pick([3, 4, 5] as const),
          address: { address: "Str. Transportatorilor 7", city: c.city, postalCode: "000000", country: c.country },
          paymentTermDays: pick([30, 45, 60]),
          vatRate: c.country === "RO" ? 21 : 0,
          currency: "EUR",
          paymentMode: "original_docs",
          contacts: [{ name: "Dispecer Demo", role: "Dispecerat", phone: "+40 700 000 002", email: `dispecerat@demo-${i + 1}.example`, accountingEmail: `contabilitate@demo-${i + 1}.example` }],
          banks: [{ iban: `RO00DEMO00000000000000${String(i + 10)}`, bank: "Banca Demo", currency: "EUR" }],
          fleetTypes: i === 4 ? ["40 tone Standard", "Platformă"] : pick([["40 tone Standard"], ["40 tone Mega", "40 tone Standard"], ["3.5 tone", "7.5 tone"]]),
          features: i === 4 ? ["Frigo"] : ["Prelată"],
          countries: ["RO", "HU", "AT", "DE", "IT", "ES", "FR"].slice(0, int(3, 7)),
          cmrInsurance: { insurer: "Asigurări Demo", policy: `CMR-DEMO-${1000 + i}`, amount: 100000, expiry: day(insuranceOffsets[i]) },
          licenceNumber: `LIC-DEMO-${200 + i}`,
          licenceExpiry: day(365),
        },
      }),
    );
  }

  // Vendors
  const vendorDefs = [
    { name: "Demo Carburanți SRL", vat: "RO00000021" },
    { name: "Exemplu Service Auto SRL", vat: "RO00000022" },
    { name: "Test Contabilitate SRL", vat: "RO00000023" },
  ];
  const vendorRecs: TmsRecord<VendorData>[] = [];
  for (const v of vendorDefs) {
    vendorRecs.push(await ins<VendorData>("vendor", { title: v.name, data: { name: v.name, vatNumber: v.vat, vatPayer: true, address: { address: "Str. Furnizorilor 3", city: "Târgu Mureș", country: "RO" }, paymentTermDays: 15, currency: "RON", contacts: [{ name: "Contact Demo", email: "office@furnizor.example" }], banks: [] } }));
  }

  // Drivers
  const drivers: TmsRecord<DriverData>[] = [];
  const driverDefs = [
    { name: "Ion Popescu (demo)", expiry: 40 },
    { name: "Vasile Ionescu (demo)", expiry: -3 },
    { name: "Mihai Georgescu (demo)", expiry: 200 },
  ];
  for (const d of driverDefs) {
    drivers.push(
      await ins<DriverData>("driver", {
        title: d.name,
        data: { name: d.name, type: "Șofer", active: true, phone: "+40 700 000 010", licence: { number: "B000000", categories: ["C", "CE"], expiry: day(d.expiry) }, alerts: [dateAlert("Atestat profesional", d.expiry + 100), dateAlert("Card tahograf", d.expiry + 30)] },
      }),
    );
  }

  // Vehicles (8)
  const vehicleDefs: { make: string; type: string; plate: string; ownerIdx: number; alerts: [string, number][] }[] = [
    { make: "DAF XF 480", type: "Cap tractor", plate: "MS 10 DMO", ownerIdx: -1, alerts: [["ITP", 12], ["Poliță RCA", 140], ["Rovinietă", 200]] },
    { make: "Schmitz Cargobull S.CS", type: "Semiremorcă prelată standard", plate: "MS 11 DMO", ownerIdx: -1, alerts: [["ITP", 75], ["Poliță RCA", 140]] },
    { make: "Volvo FH 460", type: "Cap tractor", plate: "MS 20 DMO", ownerIdx: -1, alerts: [["ITP", -12], ["Poliță RCA", 60], ["Tahograf", 300]] },
    { make: "Krone Mega Liner", type: "Semiremorcă prelată mega", plate: "MS 21 DMO", ownerIdx: -1, alerts: [["ITP", 160], ["Poliță Casco", 22]] },
    { make: "Mercedes Actros 1845", type: "Cap tractor", plate: "MS 30 DMO", ownerIdx: -1, alerts: [["ITP", 100], ["Poliță RCA", 8], ["Asigurare CMR", 90]] },
    { make: "Ford Transit 3.5t", type: "Van 3.5t", plate: "MS 40 DMO", ownerIdx: -1, alerts: [["ITP", 28], ["Schimb ulei", 45]] },
    { make: "Scania R450", type: "Cap tractor", plate: "AR 55 TST", ownerIdx: 0, alerts: [["ITP", 180], ["Poliță RCA", 100]] },
    { make: "MAN TGX 18.510", type: "Cap tractor", plate: "TM 66 TST", ownerIdx: 2, alerts: [["ITP", 33], ["Poliță RCA", 250]] },
  ];
  const vehicles: TmsRecord<VehicleData>[] = [];
  for (let i = 0; i < vehicleDefs.length; i++) {
    const v = vehicleDefs[i];
    const owner = v.ownerIdx < 0 ? own : carrierRecs[v.ownerIdx];
    vehicles.push(
      await ins<VehicleData>("vehicle", {
        title: `${v.make} — ${v.plate}`,
        status: "active",
        data: {
          ownerId: owner.id,
          ownerName: owner.data.name,
          driverId: i < 3 ? drivers[i].id : undefined,
          ownership: v.ownerIdx < 0 ? pick(["owned", "leasing"] as const) : "owned",
          status: "active",
          make: v.make,
          type: v.type,
          vin: `DEMO${String(1000000 + i * 137)}XXXXXX`.slice(0, 17),
          plate: v.plate,
          firstRegistration: `20${int(18, 23)}-0${int(1, 9)}-15`,
          fuel: "Diesel",
          euro: "Euro 6",
          maxWeightKg: 40000,
          payloadKg: 24000,
          alerts: v.alerts.map(([t, o]) => dateAlert(t, o)),
        },
      }),
    );
  }

  /* ───────── orders ───────── */

  const statusAt = (i: number): OrderStatus => {
    if (i === 9) return "cancelled";
    if (i === 14) return "no_invoice";
    if (i < 28) return "done";
    if (i < 31) return "docs_pending";
    if (i < 33) return "unloaded";
    if (i === 33) return "loaded";
    if (i < 36) return "in_progress";
    return "pending";
  };
  const loadOffset = (i: number) => {
    if (i < 28) return Math.round(-178 + (i * 148) / 27);
    return [-26, -22, -18, -7, -5, -3, -1, 0, 1, 3, 5, 7][i - 28] ?? 0;
  };
  const CARGOS: Pick<Cargo, "type" | "packaging" | "description">[] = [
    { type: "Generală", packaging: "Paleți EUR", description: "Produse alimentare ambalate" },
    { type: "Generală", packaging: "Paleți EUR", description: "Piese auto" },
    { type: "Generală", packaging: "Cutii", description: "Mobilier în kit" },
    { type: "Perisabilă", packaging: "Paleți EUR", description: "Legume și fructe proaspete" },
    { type: "Frigo", packaging: "Paleți EUR", description: "Produse lactate refrigerate" },
    { type: "Generală", packaging: "Role", description: "Hârtie în role" },
  ];

  const orders: TmsRecord<OrderData>[] = [];
  for (let i = 0; i < 40; i++) {
    const status = statusAt(i);
    const client = clientRecs[i % clientRecs.length];
    const transportType: TransportType = i % 8 === 3 ? "road_own_fleet" : i % 10 === 5 ? "road_subcontractor" : "road_forwarding";
    const ownFleet = transportType === "road_own_fleet";
    const carrier = ownFleet ? own : carrierRecs[(i * 3 + 1) % carrierRecs.length];
    const mode = rnd();
    const from = mode < 0.45 ? pick(RO_LOCS) : pick(EU_LOCS);
    let to = mode < 0.45 ? pick(EU_LOCS) : mode < 0.75 ? pick(RO_LOCS) : pick(EU_LOCS);
    if (to.city === from.city) to = pick(EU_LOCS.filter((l) => l.city !== from.city));
    const loadDate = day(loadOffset(i));
    const unloadDate = addDays(loadDate, int(2, 4));
    const revenue = int(90, 380) * 10;
    const cost = Math.round((revenue * (0.75 + rnd() * 0.15)) / 10) * 10;
    const ro = client.data.address.country === "RO";
    const roCarrier = carrier.data.address.country === "RO";
    const vehicle = vehicles[ownFleet ? i % 6 : 6 + (i % 2)];
    const plate = ownFleet ? vehicle.data.plate : `${pick(["AR", "TM", "CJ", "B", "BV"])} ${int(10, 99)} ${letters(3)}`;
    const driver = ownFleet ? drivers[i % 3].data.name : `Șofer ${letters(1)}. Demo`;
    const series = SERIES_BY_TYPE[transportType] ?? "AXL";
    const number = await store.nextNumber(counterKey("order", series), { prefix: `${series}-`, pad: 0 });
    const cargoSrc = CARGOS[i % CARGOS.length];
    const cargo: Cargo[] = [{ load: "FTL", ...cargoSrc, quantity: 33, weightKg: int(8, 24) * 1000, ldm: 13.6, reference: `PO-${int(10000, 99999)}` }];
    const flowDone = status === "done" || status === "docs_pending" || status === "unloaded" || status === "no_invoice";
    const loaded = flowDone || status === "loaded" || status === "in_progress";
    const data: OrderData = {
      date: addDays(loadDate, -int(1, 4)),
      series,
      clientId: client.id,
      carrierId: carrier.id,
      transportType,
      clientRef: `REF-${int(1000, 9999)}`,
      forwarderName: "Demo",
      client: { partnerId: client.id, contactName: "Contact Demo", rateMode: "standard", price: revenue, currency: "EUR", vatRate: ro ? 21 : 0, paymentTermDays: client.data.paymentTermDays ?? 30, paymentMode: "invoicing", payBy: "op" },
      carrier: { partnerId: carrier.id, rateMode: "standard", price: ownFleet ? undefined : cost, currency: "EUR", vatRate: ownFleet ? 0 : roCarrier ? 21 : 0, paymentTermDays: carrier.data.paymentTermDays ?? 30, paymentMode: "original_docs", payBy: "op" },
      vehicle: { truckType: "40 tone Standard", plate, trailerPlate: `${plate.split(" ")[0]} ${int(10, 99)} ${letters(3)}`, vehicleId: ownFleet ? vehicle.id : undefined, driverName: driver, driverPhone: "+40 700 000 020" },
      route: { from: `${from.city} (${from.country})`, to: `${to.city} (${to.country})`, km: int(700, 2600) },
      cargo,
      stops: [stopOf(from, "load", loadDate, "08:00"), stopOf(to, "unload", unloadDate, "10:00")],
      loadedAt: loaded ? `${loadDate}T09:30:00.000Z` : undefined,
      unloadedAt: flowDone ? `${unloadDate}T11:00:00.000Z` : undefined,
      doneAt: status === "done" ? `${addDays(unloadDate, int(1, 6))}T12:00:00.000Z` : undefined,
      extraCosts: i % 13 === 4 ? [{ id: `ec${i}`, date: unloadDate, side: "client", category: "Staționare", amount: 150, vatRate: ro ? 21 : 0, currency: "EUR", note: "Staționare la descărcare" }] : undefined,
      notes: i % 7 === 0 ? "Comandă demo: contact telefonic înainte de sosire." : undefined,
    };
    const rec = await ins<OrderData>("order", { number, status, title: `${from.city} → ${to.city}`, data });
    if (i % 5 === 0) await store.addEvent(rec.id, "note", "Clientul a cerut avizarea cu 2 ore înainte de sosire.", actor);
    orders.push(rec);
  }

  /* ───────── quotes ───────── */

  const quoteStatuses = ["available", "available", "offered", "offered", "ordered", "lost"] as const;
  for (let i = 0; i < 6; i++) {
    const client = clientRecs[(i + 2) % clientRecs.length];
    const from = pick(RO_LOCS);
    const to = pick(EU_LOCS);
    const date = day(-int(1, 30));
    const q: QuoteData = {
      date,
      clientId: client.id,
      clientName: client.data.name,
      transportType: "road_forwarding",
      source: pick(["Site", "Recomandare", "Reprezentant comercial"]),
      budget: int(100, 300) * 10,
      currency: "EUR",
      offeredPrice: quoteStatuses[i] === "available" ? undefined : int(100, 330) * 10,
      forwarderName: "Demo",
      route: { from: `${from.city} (${from.country})`, to: `${to.city} (${to.country})` },
      cargo: [{ load: "FTL", type: "Generală", packaging: "Paleți EUR", quantity: 33, weightKg: 18000 }],
      stops: [stopOf(from, "load", addDays(date, 5), "08:00"), stopOf(to, "unload", addDays(date, 8), "10:00")],
      orderId: quoteStatuses[i] === "ordered" ? orders[30].id : undefined,
      lostReason: quoteStatuses[i] === "lost" ? "Preț prea mare" : undefined,
    };
    const number = await store.nextNumber(counterKey("quote", "COT"), { prefix: "COT-", pad: 3 });
    await ins<QuoteData>("quote", { number, status: quoteStatuses[i], title: `${from.city} → ${to.city}`, data: q });
  }

  /* ───────── client invoices (up to 30) ───────── */

  const billable = orders.filter((o) => ["done", "docs_pending", "unloaded"].includes(o.status ?? ""));
  let invoiceCount = 0;
  let paidCount = 0;
  let partialCount = 0;
  let overdueCount = 0;
  for (const o of billable.slice(0, 30)) {
    const client = clientRecs.find((c) => c.id === o.data.clientId);
    if (!client) continue;
    const ro = client.data.address.country === "RO";
    const unload = o.data.stops[o.data.stops.length - 1].date ?? TODAY;
    const issueDate = addDays(unload, int(1, 5));
    if (issueDate > TODAY) continue;
    const dueDays = o.data.client.paymentTermDays;
    const dueDate = addDays(issueDate, dueDays);
    const vatKey = ro ? ("S21" as const) : ("K" as const);
    const lines = [{ service: "Servicii de transport rutier internațional", description: `${o.data.route?.from} → ${o.data.route?.to}, comanda ${o.number}`, unit: "transport", quantity: 1, price: o.data.client.price ?? 0, vatKey, orderId: o.id }];
    const totals = invoiceTotals(lines);
    const age = Math.round((new Date(`${TODAY}T12:00:00Z`).getTime() - new Date(`${issueDate}T12:00:00Z`).getTime()) / 86400000);
    const roll = rnd();
    const state: "paid" | "partial" | "unpaid" = age > 50 ? (roll < 0.75 ? "paid" : roll < 0.87 ? "partial" : "unpaid") : age > 20 ? (roll < 0.4 ? "paid" : roll < 0.5 ? "partial" : "unpaid") : "unpaid";
    const payAmount = state === "paid" ? totals.total : state === "partial" ? round2(totals.total / 2) : 0;
    let payDate: string | undefined;
    if (state !== "unpaid") {
      const d = addDays(issueDate, int(8, dueDays + 8));
      payDate = d > TODAY ? TODAY : d;
    }
    const efactura: EfacturaStatus = !ro ? "exempt" : age > 14 ? (roll < 0.6 ? "confirmed" : roll < 0.75 ? "sent" : roll < 0.9 ? "not_validated" : "invalid") : roll < 0.5 ? "not_validated" : "sent";
    const number = await store.nextNumber(counterKey("invoice", "AXL"), { prefix: "AXL-", pad: 4 });
    const data: InvoiceData = {
      docType: "invoice",
      series: "AXL",
      partnerId: client.id,
      partnerName: client.data.name,
      orderIds: [o.id],
      bankIbans: [],
      issuedBy: "Demo",
      buyerRef: o.data.clientRef,
      issueDate,
      dueDays,
      dueDate,
      sentDate: issueDate,
      currency: "EUR",
      exchangeRate: round2(4.95 + rnd() * 0.12),
      accountingCurrency: "RON",
      account: "704",
      paymentMethod: "transfer",
      lines,
      efactura,
      efacturaIndex: efactura === "confirmed" || efactura === "sent" ? `DEMO-${int(1000000, 9999999)}` : undefined,
      totals,
      paid: payAmount,
      payments: payAmount > 0 && payDate ? [{ id: `pay-${invoiceCount}`, date: payDate, amount: payAmount, method: "transfer" }] : [],
    };
    const inv = await ins<InvoiceData>("invoice", { number, status: state, title: `${number} — ${client.data.name}`, data });
    if (payAmount > 0 && payDate) {
      const receipt = invoiceCount % 4 === 0 ? await store.nextNumber(counterKey("receipt", "AXLC"), { prefix: "AXLC-", pad: 4 }) : undefined;
      await ins<PaymentData>("payment", { title: `Încasare ${number}`, data: { direction: "in", invoiceId: inv.id, invoiceKind: "invoice", partnerId: client.id, partnerName: client.data.name, date: payDate, amount: payAmount, currency: "EUR", method: "transfer", receiptNumber: receipt } });
    }
    await store.update<OrderData>(o.id, { data: { invoiceIds: [inv.id] } }, actor);
    invoiceCount += 1;
    if (state === "paid") paidCount += 1;
    if (state === "partial") partialCount += 1;
    if (state !== "paid" && dueDate < TODAY) overdueCount += 1;
  }

  /* ───────── carrier invoices (12) ───────── */

  const carrierOrders = orders.filter((o) => o.data.transportType !== "road_own_fleet" && ["done", "docs_pending", "unloaded"].includes(o.status ?? ""));
  const ciStatuses = ["paid", "paid", "paid", "paid", "paid", "partial", "unpaid", "unpaid", "unpaid", "blocked", "docs_pending", "docs_pending"] as const;
  for (let i = 0; i < 12 && i < carrierOrders.length; i++) {
    const o = carrierOrders[i];
    const carrier = carrierRecs.find((c) => c.id === o.data.carrierId);
    if (!carrier) continue;
    const unload = o.data.stops[o.data.stops.length - 1].date ?? TODAY;
    const received = addDays(unload, int(3, 12));
    const issueDate = addDays(received, -int(1, 3));
    const dueDays = o.data.carrier.paymentTermDays;
    const lines = [{ description: `Transport ${o.data.route?.from} → ${o.data.route?.to}, comanda ${o.number}`, unit: "transport", quantity: 1, price: o.data.carrier.price ?? 0, vatRate: o.data.carrier.vatRate }];
    const totals = simpleTotals(lines);
    const st = ciStatuses[i];
    const amount = st === "paid" ? totals.total : st === "partial" ? round2(totals.total / 2) : 0;
    const invoiceNumber = `FT-${carrier.data.name.slice(0, 3).toUpperCase()}-${int(100, 999)}${i}`;
    const pd = addDays(received, int(10, dueDays));
    const payDate = pd > TODAY ? TODAY : pd;
    const data: CarrierInvoiceData = {
      docType: "invoice",
      partnerId: carrier.id,
      partnerName: carrier.data.name,
      invoiceNumber,
      orderIds: [o.id],
      paymentMethod: "op",
      issueDate,
      receivedDate: received,
      dueDays,
      dueDate: addDays(received, dueDays),
      currency: "EUR",
      exchangeRate: round2(4.95 + rnd() * 0.12),
      lines,
      totals,
      paid: amount,
      payments: amount > 0 ? [{ id: `cpay-${i}`, date: payDate, amount, method: "op" }] : [],
    };
    const inv = await ins<CarrierInvoiceData>("carrier_invoice", { number: invoiceNumber, status: st, title: `${invoiceNumber} — ${carrier.data.name}`, data });
    if (amount > 0) await ins<PaymentData>("payment", { title: `Plată ${invoiceNumber}`, data: { direction: "out", invoiceId: inv.id, invoiceKind: "carrier_invoice", partnerId: carrier.id, partnerName: carrier.data.name, date: payDate, amount, currency: "EUR", method: "op" } });
    await store.update<OrderData>(o.id, { data: { carrierInvoiceIds: [inv.id] } }, actor);
  }

  /* ───────── vendor invoices (8) + expenses (15) ───────── */

  const vendorCats = ["Combustibil", "Reparații auto", "Contabilitate", "Combustibil", "Anvelope", "Telefon", "Combustibil", "Contabilitate"];
  for (let i = 0; i < 8; i++) {
    const v = vendorRecs[i % 3];
    const issueDate = day(-int(5, 150));
    const lines = [{ description: `${vendorCats[i]} (demo)`, quantity: 1, price: int(200, 3500), vatRate: 21 }];
    const totals = simpleTotals(lines);
    const paid = i % 3 !== 2;
    const data: VendorInvoiceData = {
      partnerId: v.id,
      partnerName: v.data.name,
      invoiceNumber: `FF-DEMO-${100 + i}`,
      category: vendorCats[i],
      expenseType: i % 2 === 0 ? "direct" : "indirect",
      vehicleId: i % 2 === 0 ? vehicles[i % 6].id : undefined,
      issueDate,
      dueDate: addDays(issueDate, 15),
      currency: "RON",
      lines,
      totals,
      paid: paid ? totals.total : 0,
      payments: paid ? [{ id: `vpay-${i}`, date: addDays(issueDate, 10), amount: totals.total, method: "op" }] : [],
    };
    await ins<VendorInvoiceData>("vendor_invoice", { number: data.invoiceNumber, status: paid ? "paid" : "unpaid", title: `${data.invoiceNumber} — ${v.data.name}`, data });
  }
  const expenseCats = ["Combustibil", "Taxe de drum", "Vinietă", "RCA", "Anvelope", "Reparații auto", "AdBlue", "Telefon", "Internet", "Contabilitate", "Servicii online", "Google Ads", "Comisioane bancare", "Papetărie", "Leasing"];
  const directCats = ["Combustibil", "Taxe de drum", "Vinietă", "Anvelope", "Reparații auto", "AdBlue", "Leasing", "RCA"];
  for (let i = 0; i < 15; i++) {
    const cat = expenseCats[i];
    const direct = directCats.includes(cat);
    const paid = i % 4 !== 3;
    const currency: Currency = i % 5 === 1 ? "EUR" : "RON";
    const data: ExpenseData = {
      vendorId: i < 6 ? vendorRecs[i % 3].id : undefined,
      vendorName: i < 6 ? vendorRecs[i % 3].data.name : undefined,
      category: cat,
      expenseType: direct ? "direct" : "indirect",
      vehicleId: direct ? vehicles[i % 6].id : undefined,
      driverId: direct && i % 3 === 0 ? drivers[i % 3].id : undefined,
      date: day(-int(3, 170)),
      currency,
      exchangeRate: currency === "EUR" ? 4.97 : undefined,
      amount: currency === "EUR" ? int(30, 400) : int(100, 2500),
      vatRate: 21,
      description: `${cat} (demo)`,
      paid,
    };
    await ins<ExpenseData>("expense", { status: paid ? "paid" : "unpaid", title: `${cat} — ${data.date}`, data });
  }

  /* ───────── incidents + tasks ───────── */

  const incidents: IncidentData[] = [
    { partnerKind: "carrier", partnerId: carrierRecs[2].id, partnerName: carrierRecs[2].data.name, orderId: orders[20].id, date: day(-40), type: "delay", description: "Întârziere de 6 ore la descărcare, fără anunț prealabil.", cost: 120, currency: "EUR" },
    { partnerKind: "client", partnerId: clientRecs[1].id, partnerName: clientRecs[1].data.name, orderId: orders[12].id, date: day(-75), type: "payment", description: "Factură plătită cu 25 de zile întârziere.", cost: 0, currency: "EUR" },
    { partnerKind: "carrier", partnerId: carrierRecs[7].id, partnerName: carrierRecs[7].data.name, orderId: orders[26].id, date: day(-12), type: "damage", description: "Doi paleți avariați la transport; în curs de constatare.", cost: 480, currency: "EUR" },
  ];
  const incStatus = ["resolved", "resolved", "active"];
  for (let i = 0; i < incidents.length; i++) await ins<IncidentData>("incident", { status: incStatus[i], title: `${incidents[i].partnerName} — ${incidents[i].type}`, data: incidents[i] });

  const tasks: { title: string; status: string; data: TaskData }[] = [
    { title: "Verifică ITP-ul capului tractor MS 20 DMO", status: "todo", data: { priority: "urgent", dueDate: day(-1), assigneeName: "Demo", description: "ITP expirat. Programează inspecția." } },
    { title: "Cere CMR original de la Test Frigo Trans", status: "doing", data: { priority: "high", dueDate: day(2), assigneeName: "Demo" } },
    { title: "Reînnoiește asigurarea CMR a transportatorului Demo Road Cargo", status: "waiting", data: { priority: "normal", dueDate: day(10), assigneeName: "Demo" } },
    { title: "Trimite oferta către Beispiel Handels GmbH", status: "todo", data: { priority: "high", dueDate: day(1), assigneeName: "Demo" } },
    { title: "Reconciliază extrasul de cont din noiembrie", status: "doing", data: { priority: "normal", dueDate: day(5), assigneeName: "Demo" } },
    { title: "Actualizează tarifele pe ruta RO–DE", status: "todo", data: { priority: "low", dueDate: day(20), assigneeName: "Demo" } },
    { title: "Încasează factura restantă de la Exemplu Mobila", status: "todo", data: { priority: "urgent", dueDate: day(0), assigneeName: "Demo" } },
    { title: "Arhivează documentele comenzilor din septembrie", status: "done", data: { priority: "low", dueDate: day(-10), assigneeName: "Demo" } },
  ];
  for (const t of tasks) await ins<TaskData>("task", { status: t.status, title: t.title, data: t.data });

  /* ───────── summary ───────── */

  const labels: [TmsKind, string][] = [
    ["client", "clienți"], ["carrier", "transportatori (cu propria firmă)"], ["vendor", "furnizori"], ["location", "locații"], ["customs", "puncte vamale"],
    ["vehicle", "vehicule"], ["driver", "șoferi"], ["order", "comenzi"], ["quote", "cotații"], ["invoice", "facturi clienți"], ["carrier_invoice", "facturi transportatori"],
    ["vendor_invoice", "facturi furnizori"], ["payment", "încasări / plăți"], ["expense", "cheltuieli"], ["incident", "incidente"], ["task", "task-uri"],
  ];
  console.log("\nSeed TMS local terminat (.data/tms.json)");
  for (const [k, l] of labels) console.log(`  ${String(created[k] ?? 0).padStart(3)}  ${l}`);
  console.log(`  Facturi clienți: ${paidCount} plătite, ${partialCount} parțiale, ${invoiceCount - paidCount - partialCount} neplătite, din care ${overdueCount} restante (inclusiv parțiale).`);
  const counters = await store.counters();
  console.log("  Contoare: " + counters.map((c) => `${c.series}→${c.nextValue}`).join(", "));
}

main().catch((err) => {
  console.error("Seed eșuat:", err instanceof Error ? err.message : err);
  process.exit(1);
});
