/**
 * Data shapes + option lists of every TMS module. Labels follow Quick Cargo's wording (the team is used to it).
 * Isomorphic (no server imports): safe for client components (selects, badges).
 *
 * Conventions: dates "YYYY-MM-DD", datetimes ISO, money as number (2 decimals) + Currency, ids = TmsRecord ids.
 */

/* ───────────────────────── Shared options ───────────────────────── */

export const CURRENCIES = ["EUR", "RON", "USD", "GBP"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const TRANSPORT_TYPES = {
  road_forwarding: "Rutier - Expediții",
  road_own_fleet: "Rutier - Flotă proprie",
  road_subcontractor: "Rutier - Flotă subcontractori",
  road_transshipment: "Rutier - Transbordare",
  road_groupage: "Rutier - Grupaj",
  air: "Aerian - Expediții",
  sea: "Maritim - Expediții",
  rail: "Feroviar - Expediții",
} as const;
export type TransportType = keyof typeof TRANSPORT_TYPES;

export const PAYMENT_TERMS_MODE = {
  original_docs: "De la primire documente în original",
  scanned_docs: "De la primire documente scanate / email",
  invoicing: "De la facturare",
  unloading: "De la descărcare",
  loading: "De la încărcare",
  before_unloading: "Înainte de descărcare",
  month_end: "De la sfârșitul lunii",
  working_days: "Zile lucrătoare",
} as const;
export type PaymentTermsMode = keyof typeof PAYMENT_TERMS_MODE;

export const PAY_BY = { op: "OP (Ordin de plată)", cash: "Cash (Numerar)", bo: "BO (Bilet la ordin)", cec: "Fila CEC" } as const;
export type PayBy = keyof typeof PAY_BY;

export const RATE_MODES = { standard: "Tarif standard", per_km: "Tarif per km", per_ton: "Tarif per tonă" } as const;
export type RateMode = keyof typeof RATE_MODES;

export const CARGO_TYPES = ["Generală", "ADR", "Frigo", "Perisabilă", "Agabaritic", "Vehicul"] as const;
export const ADR_CLASSES = ["Fără", "Clasă 1", "Clasă 2", "Clasă 3", "Clasă 4.1", "Clasă 4.2", "Clasă 4.3", "Clasă 5.1", "Clasă 5.2", "Clasă 6.1", "Clasă 6.2", "Clasă 7", "Clasă 8", "Clasă 9"] as const;
export const PACKAGING = ["Paleți EUR", "Paleți industriali", "Colete", "Cutii", "Saci", "Big bag", "Role", "Vrac", "Trunk", "Altele"] as const;

export const LEAD_SOURCES = ["Site", "Social media", "Google / Google Ads", "Recomandare", "Reprezentant comercial", "Altele"] as const;

export const COUNTRIES: Record<string, string> = {
  RO: "România", HU: "Ungaria", BG: "Bulgaria", AT: "Austria", DE: "Germania", IT: "Italia", FR: "Franța", ES: "Spania",
  PT: "Portugalia", NL: "Olanda", BE: "Belgia", LU: "Luxemburg", PL: "Polonia", CZ: "Cehia", SK: "Slovacia", SI: "Slovenia",
  HR: "Croația", RS: "Serbia", MD: "Moldova", UA: "Ucraina", GR: "Grecia", TR: "Turcia", GB: "Marea Britanie", IE: "Irlanda",
  DK: "Danemarca", SE: "Suedia", NO: "Norvegia", FI: "Finlanda", CH: "Elveția", LT: "Lituania", LV: "Letonia", EE: "Estonia",
  BA: "Bosnia și Herțegovina", MK: "Macedonia de Nord", AL: "Albania", ME: "Muntenegru", CY: "Cipru", MT: "Malta",
};
export const EU_VAT_PREFIX: Record<string, string> = { GR: "EL" }; // VIES uses EL for Greece

/* ───────────────────────── Partners ───────────────────────── */

export type Contact = { name?: string; role?: string; phone?: string; mobile?: string; email?: string; accountingEmail?: string; agentId?: string };
export type BankAccount = { iban: string; bank?: string; currency?: Currency; swift?: string };
export type Address = { address?: string; city?: string; county?: string; postalCode?: string; country?: string };

export type PartnerBase = {
  name: string;
  vatNumber?: string; // CUI / CIF
  regNumber?: string; // Nr. Reg. Com. (J)
  vatPayer?: boolean;
  rating?: 1 | 2 | 3 | 4 | 5;
  blocked?: boolean;
  blockedReason?: string;
  source?: string;
  notes?: string;
  address: Address;
  correspondence?: Address;
  paymentTermDays?: number;
  vatRate?: number;
  currency?: Currency;
  paymentMode?: PaymentTermsMode;
  contractNumber?: string;
  contractExpiry?: string;
  contacts: Contact[];
  banks: BankAccount[];
  anaf?: { checkedAt: string; name?: string; address?: string; vatPayer?: boolean; inactive?: boolean; note?: string };
  files?: { path: string; name: string; docType?: string; size?: number; uploadedAt: string; uploadedBy?: string }[];
};

export type ClientData = PartnerBase & {
  /** Prospect = client neconfirmat încă (CRM). */
  prospect?: boolean;
  insured?: boolean;
  insuredAmount?: number;
  insuranceNotes?: string;
  penaltyPerDay?: number; // % / zi
  invoiceContent?: "invoice" | "invoice_cmr" | "invoice_cmr_confirmation";
  autoInvoiceSeries?: string;
  notifyOrderStatus?: boolean;
  notifyInvoice?: boolean;
  turnover?: number;
  caen?: string;
  employees?: number;
};

export const FLEET_TYPES = ["2.4 tone", "3.5 tone", "7.5 tone", "40 tone Standard", "40 tone Mega", "Frigorific (Frigo)", "Frigorific 40 tone", "Platformă", "Trailer Low bed", "Trailer Normal", "Benă", "Walking Floor", "Tandem", "Transport autoturisme", "Coilmulde", "Prelată extensibilă", "Hiab"] as const;
export const FLEET_FEATURES = ["Frigo", "ADR", "Sumal", "Stendere", "Lift", "Rampă", "Dubă", "Prelată", "GMP+", "Double Deck"] as const;

export type CarrierData = PartnerBase & {
  fleetTypes?: string[];
  features?: string[];
  countries?: string[]; // Țări frecventate (ISO2)
  /** Propria firmă, pentru comenzile pe flotă proprie. */
  isOwnCompany?: boolean;
  cmrInsurance?: { insurer?: string; policy?: string; amount?: number; expiry?: string };
  licenceNumber?: string;
  licenceExpiry?: string;
  /** Id-ul lead-ului de pe site din care a fost creat (înscriere transportator). */
  leadId?: string;
};

export type VendorData = PartnerBase;

export type LocationData = { company?: string; address: string; city: string; postalCode?: string; country: string; contact?: string; phone?: string; gps?: string; hours?: string; notes?: string };
/* ───────────────────────── Rute ───────────────────────── */

export type RoutePoint = { lat: number; lon: number; label?: string; locationId?: string };
export type RouteProfile = { type: "truck"; weightT?: number; heightM?: number; hazmat?: boolean };
export type RouteData = {
  name: string;
  /** Origine, puncte intermediare, destinație (minimum 2). */
  points: RoutePoint[];
  profile: RouteProfile;
  /** Geometria rutei [lat, lon][] simplificată la cel mult 1500 de puncte. */
  geometry?: [number, number][];
  distanceKm?: number;
  durationMin?: number;
  provider?: string;
  /** Calculată cu profil de autoturism (aproximativ). */
  approximate?: boolean;
  computedAt?: string;
  notes?: string;
};

export type CustomsData = { name: string; address: string; city?: string; postalCode?: string; country?: string; phone?: string; email?: string; schedule?: string; code?: string };

/* ───────────────────────── Orders & quotes ───────────────────────── */

export const ORDER_STATUS = {
  pending: "În așteptare",
  in_progress: "În desfășurare",
  loaded: "Marfă încărcată",
  unloaded: "Marfă descărcată",
  docs_pending: "Documente în așteptare",
  done: "Finalizată",
  cancelled: "Anulată",
  no_invoice: "Exclusă de la facturare",
} as const;
export type OrderStatus = keyof typeof ORDER_STATUS;
export const ORDER_FLOW: OrderStatus[] = ["pending", "in_progress", "loaded", "unloaded", "docs_pending", "done"];

export const QUOTE_STATUS = { available: "Disponibilă", offered: "Ofertată", ordered: "Comandă emisă", lost: "Pierdută", cancelled: "Anulată" } as const;
export type QuoteStatus = keyof typeof QUOTE_STATUS;

export type Cargo = {
  load: "FTL" | "LTL";
  type?: string;
  packaging?: string;
  quantity?: number;
  weightKg?: number;
  length?: number;
  width?: number;
  height?: number;
  volumeM3?: number;
  ldm?: number;
  ramp?: boolean;
  palletExchange?: boolean;
  adrClass?: string;
  reference?: string;
  description?: string;
};

export type Stop = {
  kind: "load" | "unload";
  date?: string;
  time?: string;
  dateTo?: string;
  timeTo?: string;
  reference?: string;
  locationId?: string;
  company?: string;
  address: string;
  city: string;
  postalCode?: string;
  country: string;
  contact?: string;
  gps?: string;
  notes?: string;
  customsId?: string;
  /** Ora reală (din execuție). */
  doneAt?: string;
};

export type PartyTerms = {
  partnerId?: string;
  contactName?: string;
  rateMode: RateMode;
  /** Preț total (fără TVA). */
  price?: number;
  currency: Currency;
  vatRate: number;
  paymentTermDays: number;
  paymentMode?: PaymentTermsMode;
  payBy?: PayBy;
  priceInfo?: string;
  extraInfo?: string;
};

export type ExtraCost = { id: string; date: string; side: "client" | "carrier"; category: "Dislocare" | "Taxe de drum" | "Staționare" | "Altele"; amount: number; vatRate: number; currency: Currency; note?: string };

export const ORDER_DOC_TYPES = {
  client_confirmation: "Confirmare comandă client",
  carrier_confirmation: "Confirmare comandă transportator",
  cmr: "CMR",
  carrier_invoice: "Factura de la transportator",
  pod: "POD / aviz",
  other: "Acte adiționale",
} as const;
export type OrderDocType = keyof typeof ORDER_DOC_TYPES;

export type OrderFile = { path: string; name: string; docType: OrderDocType; size?: number; uploadedAt: string; uploadedBy?: string };

export type OrderData = {
  date: string;
  series: string;
  /** Denormalizate din client.partnerId / carrier.partnerId (filtre rapide `where`). */
  clientId?: string;
  carrierId?: string;
  transportType: TransportType;
  clientRef?: string;
  forwarderId?: string; // utilizatorul responsabil
  forwarderName?: string;
  client: PartyTerms;
  carrier: PartyTerms;
  vehicle: { truckType?: string; plate?: string; trailerPlate?: string; vehicleId?: string; driverName?: string; driverPhone?: string; notes?: string };
  route?: { from?: string; to?: string; manual?: boolean; km?: number; kmEmpty?: number; kmLoaded?: number };
  /** Ruta salvată (Rute) folosită pentru km și hartă. */
  routeId?: string;
  /** Poziție reală raportată (faza 2: din telefonul șoferului). */
  lastPosition?: { lat: number; lon: number; at: string; accuracy?: number; source?: "driver" | "provider" };
  /** ETA din serviciul de rute (cache 15 min, vezi trip-live.ts). */
  eta?: { at: string; etaIso: string; remainingKm: number; source: string };
  /** Stare geofence (auto-status.ts): prima intrare / ieșire din raza fiecărei opriri (cheie = indexul opririi). */
  geo?: { enter?: Record<string, string>; exit?: Record<string, string> };
  /** Traseul real raportat de telefonul șoferului (ultimele 300 de puncte). */
  positions?: { lat: number; lon: number; at: string; accuracy?: number }[];
  cargo: Cargo[];
  stops: Stop[];
  extraCosts?: ExtraCost[];
  trip?: { startAt?: string; arrivedLoadingAt?: string; arrivedUnloadingAt?: string; endAt?: string; kmTotal?: number; kmEmpty?: number; kmLoaded?: number };
  uit?: { code: string; date?: string; plate?: string; trailer?: string; notes?: string }[];
  files?: OrderFile[];
  notes?: string;
  quoteId?: string;
  leadId?: string;
  parentOrderId?: string; // transbordare
  invoiceIds?: string[];
  carrierInvoiceIds?: string[];
  /** Data efectivă (pentru rapoarte), completată automat la schimbarea statusului. */
  loadedAt?: string;
  unloadedAt?: string;
  doneAt?: string;
};

export type QuoteData = {
  date: string;
  clientId?: string;
  clientName?: string;
  transportType: TransportType;
  source?: string;
  budget?: number;
  currency: Currency;
  offeredPrice?: number;
  forwarderId?: string;
  forwarderName?: string;
  receivedAt?: string;
  route?: { from?: string; to?: string };
  cargo: Cargo[];
  stops: Stop[];
  exchanges?: { date?: string; time?: string; name: string }[];
  notes?: string;
  lostReason?: string;
  orderId?: string;
  leadId?: string;
};

export type CmrData = {
  orderId?: string;
  sender: { name: string; address?: string; country?: string };
  consignee: { name: string; address?: string; country?: string };
  pickup: { place?: string; country?: string; date?: string };
  delivery: { place?: string; country?: string };
  carrierName?: string;
  carrierAddress?: string;
  plate?: string;
  driverName?: string;
  senderInstructions?: string;
  documentsHanded?: string;
  goods: { packages?: number; packaging?: string; nature?: string; grossKg?: number; volumeM3?: number }[];
  specialAgreements?: string;
  otherParticulars?: string;
  cashOnDelivery?: string;
  issuedIn?: string;
  issuedOn?: string;
};

/* ───────────────────────── Invoices & payments ───────────────────────── */

export const INVOICE_DOC_TYPES = { invoice: "Factură", storno: "Factură storno", advance: "Factură avans", proforma: "Factură proformă", self: "Autofactură", debit_note: "Notă de debit" } as const;
export type InvoiceDocType = keyof typeof INVOICE_DOC_TYPES;

export const INVOICE_STATUS = { unpaid: "Neplătită", partial: "Parțial", paid: "Plătită", cancelled: "Anulată" } as const;
export type InvoiceStatus = keyof typeof INVOICE_STATUS;

export const CARRIER_INVOICE_STATUS = { unpaid: "Neplătită", partial: "Parțial", paid: "Plătită", blocked: "Blocată la plată", docs_pending: "Documente în așteptare" } as const;
export type CarrierInvoiceStatus = keyof typeof CARRIER_INVOICE_STATUS;

export const EFACTURA_STATUS = { not_validated: "Nevalidată", invalid: "Invalidă", sent: "Trimisă", confirmed: "Confirmată", exempt: "Exceptată" } as const;
export type EfacturaStatus = keyof typeof EFACTURA_STATUS;

/** Cote TVA cu codul de categorie UBL (BT-151). */
export const VAT_CODES = [
  { key: "S21", label: "21% - (S) - Normală", rate: 21, code: "S" },
  { key: "S11", label: "11% - (S) - Redusă", rate: 11, code: "S" },
  { key: "AE", label: "0% - (AE) - Taxare inversă", rate: 0, code: "AE" },
  { key: "Z", label: "0% - (Z) - Cotă zero", rate: 0, code: "Z" },
  { key: "E", label: "0% - (E) - Scutit", rate: 0, code: "E" },
  { key: "K", label: "0% - (K) - Intracomunitar", rate: 0, code: "K" },
  { key: "G", label: "0% - (G) - Export în afara UE", rate: 0, code: "G" },
  { key: "O", label: "Neimpozabil - (O)", rate: 0, code: "O" },
] as const;
export type VatKey = (typeof VAT_CODES)[number]["key"];

export const UNITS = ["transport", "cursă", "lună", "kilometru", "tonă", "bucată", "oră", "zi", "palet"] as const;

export const PAYMENT_METHODS = { transfer: "Transfer bancar", op: "Ordin de plată", cash: "Numerar", card: "Card online", statement: "Extras de cont", bo: "Bilet la ordin", other: "Altă încasare" } as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

export type InvoiceLine = { service: string; description?: string; unit: string; quantity: number; price: number; vatKey: VatKey; orderId?: string };

export type InvoiceData = {
  docType: InvoiceDocType;
  series: string;
  partnerId: string;
  partnerName?: string;
  orderIds: string[];
  bankIbans: string[];
  issuedBy?: string;
  buyerRef?: string; // BT-10
  contractRef?: string; // BT-12
  despatchRef?: string; // BT-16
  issueDate: string;
  dueDays: number;
  dueDate: string;
  sentDate?: string; // data expedierii facturii
  currency: Currency;
  exchangeRate?: number; // RON per 1 unitate valută (BNR)
  accountingCurrency: "RON";
  account?: string; // cont contabil (704 …)
  paymentMethod: PaymentMethod;
  lines: InvoiceLine[];
  discount?: { mode: "percent" | "fixed"; value: number };
  notes?: string;
  awb?: string;
  efactura: EfacturaStatus;
  efacturaIndex?: string;
  /** Data trimiterii în SPV (ISO). */
  efacturaSentAt?: string;
  /** Id pentru descărcarea răspunsului ANAF. */
  efacturaDownloadId?: string;
  /** Erorile returnate de ANAF (încărcare sau validare). */
  efacturaErrors?: string[];
  /** Ultimul rezultat al validării la ANAF. */
  efacturaValidation?: { ok: boolean; messages: string[]; at: string };
  /** Ultima verificare a statusului în SPV (ISO). */
  efacturaCheckedAt?: string;
  stornoOf?: string; // id factura stornată
  /** Totaluri calculate la salvare (pentru liste / rapoarte rapide). */
  totals: { net: number; vat: number; total: number };
  paid: number;
  payments?: { id: string; date: string; amount: number; method: PaymentMethod; note?: string; receiptNumber?: string }[];
};

export type CarrierInvoiceData = {
  docType: InvoiceDocType;
  partnerId: string; // transportator
  partnerName?: string;
  invoiceNumber: string;
  orderIds: string[];
  paymentMethod: PaymentMethod;
  payInEur?: boolean;
  anafIndex?: string;
  issueDate: string;
  receivedDate: string;
  dueDays: number;
  dueDate: string;
  currency: Currency;
  exchangeRate?: number;
  lines: { description: string; unit?: string; quantity: number; price: number; vatRate: number }[];
  discount?: { mode: "percent" | "fixed"; value: number };
  notes?: string;
  totals: { net: number; vat: number; total: number };
  paid: number;
  payments?: { id: string; date: string; amount: number; method: PaymentMethod; note?: string }[];
  file?: { path: string; name: string };
};

export const EXPENSE_CATEGORIES = [
  "Combustibil", "Taxe de drum", "Vinietă", "RCA", "Casco", "Anvelope", "Reparații auto", "Piese auto", "AdBlue", "Leasing",
  "Chirie clădiri", "Chirie echipamente", "Energie electrică", "Gaz", "Apă", "Telefon", "Internet", "Contabilitate", "Consultanță",
  "Servicii online", "Google Ads", "Anunțuri online", "Materiale promoționale", "Papetărie", "Salarii", "Contribuții salariale",
  "Tichete", "Comisioane bancare", "Dobânzi", "Masă la restaurant", "Cadouri", "Transport", "Altele",
] as const;

export type VendorInvoiceData = {
  partnerId: string;
  partnerName?: string;
  invoiceNumber: string;
  description?: string;
  category: string;
  expenseType: "direct" | "indirect";
  vehicleId?: string;
  /** Combustibil: litri alimentați și kilometrajul la alimentare (pentru consumul mediu). */
  liters?: number;
  odometerKm?: number;
  /** Id-ul mesajului ANAF SPV din care a fost importată. */
  anafIndex?: string;
  issueDate: string;
  dueDate: string;
  currency: Currency;
  exchangeRate?: number;
  lines: { description: string; quantity: number; price: number; vatRate: number }[];
  totals: { net: number; vat: number; total: number };
  paid: number;
  payments?: { id: string; date: string; amount: number; method: PaymentMethod; note?: string }[];
  file?: { path: string; name: string };
};

/** Încasare / plată independentă (chitanță sau plată), legată de o factură. */
export type PaymentData = {
  direction: "in" | "out";
  invoiceId: string;
  invoiceKind: "invoice" | "carrier_invoice" | "vendor_invoice";
  partnerId?: string;
  partnerName?: string;
  date: string;
  amount: number;
  currency: Currency;
  method: PaymentMethod;
  receiptNumber?: string;
  note?: string;
};

/* ───────────────────────── Fleet, people, ops ───────────────────────── */

export const VEHICLE_TYPES = ["Cap tractor", "Semiremorcă prelată standard", "Semiremorcă prelată mega", "Semiremorcă frigorifică", "Platformă", "Dubă", "Van 3.5t", "Camion 7.5t", "Camion 12t", "Camion 40t", "Camion 40t Mega", "Autoturism", "Altele"] as const;
export const VEHICLE_STATUS = { active: "Activ", inactive: "Inactiv temporar", sold: "Vândut" } as const;
export const OWNERSHIP = { owned: "Proprietar", leasing: "Leasing", rented: "Închiriat" } as const;
export const VEHICLE_ALERT_TYPES = ["ITP", "Poliță RCA", "Poliță Casco", "Asigurare CMR", "Licență transport", "Copie conformă", "Rovinietă", "Tahograf", "Schimb ulei", "Anvelope", "Plăcuțe frână", "Discuri frână", "Stingător", "Trusă medicală", "Revizie", "Altele"] as const;

export const MAINTENANCE_TYPES = ["Schimb ulei", "Revizie generală", "Filtre", "Plăcuțe frână", "Discuri frână", "Anvelope", "Ungere", "Altele"] as const;
export const DEFAULT_WARN_KM = 1500;

/** O citire a kilometrajului (odometru). `trip` / `gps` sunt rezervate citirilor automate. */
export type OdometerReading = { id: string; date: string; km: number; source: "manual" | "trip" | "gps"; note?: string };
/** Plan de mentenanță după km și / sau timp. */
export type MaintenancePlan = { id: string; type: string; everyKm?: number; everyMonths?: number; lastKm?: number; lastDate?: string; warnKm?: number; notes?: string };

export type DatedAlert = { id: string; type: string; date?: string; expiry: string; daysBefore: number; km?: number; notes?: string; done?: boolean };

export type VehicleData = {
  ownerId?: string; // carrier id (propria firmă sau subcontractor)
  ownerName?: string;
  /** Șoferii asociați camionului (mai mulți pe același camion). Citește mereu prin `vehicleDriverIds()`. */
  driverIds?: string[];
  /** Legacy / compatibilitate: primul șofer din `driverIds`. */
  driverId?: string;
  ownership?: keyof typeof OWNERSHIP;
  status: keyof typeof VEHICLE_STATUS;
  make: string; // Marcă / Model
  type?: string;
  vin?: string; // serie șasiu
  plate: string;
  firstRegistration?: string;
  fuel?: "Diesel" | "Benzină" | "Hibrid" | "Electric";
  euro?: string;
  maxWeightKg?: number;
  payloadKg?: number;
  pallets?: number;
  length?: number;
  width?: number;
  height?: number;
  gps?: { provider?: string; deviceId?: string };
  alerts: DatedAlert[];
  odometer?: OdometerReading[];
  maintenance?: MaintenancePlan[];
  files?: { path: string; name: string; docType?: string; uploadedAt: string }[];
  notes?: string;
};

export const EMPLOYEE_TYPES = ["Șofer", "Dispecer", "Contabil", "Manager"] as const;
export type DriverData = {
  name: string;
  type: (typeof EMPLOYEE_TYPES)[number];
  active: boolean;
  phone?: string;
  email?: string;
  hiredAt?: string;
  licence?: { number?: string; categories?: string[]; expiry?: string };
  alerts: DatedAlert[];
  notes?: string;
};

export const INCIDENT_TYPES = { payment: "Plată", transport: "Transport", damage: "Daună marfă", delay: "Întârziere", other: "Altul" } as const;
export const INCIDENT_STATUS = { active: "Activ", resolved: "Rezolvat", unresolved: "Nerezolvat" } as const;
export type IncidentData = { partnerKind?: "client" | "carrier" | "driver"; partnerId?: string; partnerName?: string; orderId?: string; date: string; type: keyof typeof INCIDENT_TYPES; description?: string; cost?: number; currency?: Currency };

export const TASK_STATUS = { todo: "De făcut", doing: "În lucru", waiting: "În așteptare", done: "Finalizat" } as const;
export const TASK_PRIORITY = { low: "Scăzută", normal: "Normală", high: "Ridicată", urgent: "Urgentă" } as const;
export type TaskData = {
  description?: string;
  priority: keyof typeof TASK_PRIORITY;
  dueDate?: string;
  assigneeId?: string;
  assigneeName?: string;
  related?: { kind: string; id: string; label: string };
  /** "alert" = created automatically from an alert (lib/tms/alert-tasks.ts). */
  source?: "alert";
  /** Stable key of the alert that produced the task (dedupe). */
  alertKey?: string;
  /** Link to the record the alert is about. */
  alertHref?: string;
};

export type ExpenseData = {
  vendorId?: string;
  vendorName?: string;
  category: string;
  expenseType: "direct" | "indirect";
  vehicleId?: string;
  driverId?: string;
  /** Combustibil: litri alimentați și kilometrajul la alimentare (pentru consumul mediu). */
  liters?: number;
  odometerKm?: number;
  date: string;
  currency: Currency;
  exchangeRate?: number;
  amount: number;
  vatRate?: number;
  description?: string;
  paid?: boolean;
  file?: { path: string; name: string };
};

/* ───────────────────────── Settings ───────────────────────── */

export type CompanySettings = {
  name: string;
  vatNumber: string;
  regNumber?: string;
  shareCapital?: string;
  vatOnCollection?: boolean;
  address: Address;
  /** Adresa de corespondență (apare pe comanda de transport). */
  correspondence?: Address;
  /** Persoana de contact și telefonul ei (pe comanda de transport). */
  contactPerson?: string;
  contactPhone?: string;
  branches?: (Address & { name: string })[];
  email?: string;
  phone?: string;
  website?: string;
  banks: BankAccount[];
  logoPath?: string;
  stampPath?: string;
  invoiceNotes?: string;
  invoiceColor?: string;
  defaultVatKey?: VatKey;
  defaultPaymentTermDays?: number;
};

export type SeriesDoc = "order" | "invoice" | "proforma" | "receipt" | "quote" | "cmr" | "debit_note";
export const SERIES_DOC_LABEL: Record<SeriesDoc, string> = {
  order: "Comandă",
  invoice: "Factură",
  proforma: "Factură proformă",
  receipt: "Chitanță",
  quote: "Cotație",
  cmr: "CMR",
  debit_note: "Notă de debit",
};

/** Liste editabile din Setări > Nomenclatoare (override peste valorile implicite de mai sus). */
export type Nomenclatures = { cargoTypes: string[]; invoiceServices: string[]; expenseCategories: string[]; packaging: string[] };

export const TEMPLATE_KEYS = {
  order_carrier: "Comandă transport – transportator",
  order_client: "Confirmare comandă – client",
  goods_loaded_client: "Marfă încărcată – client",
  goods_unloaded_client: "Marfă descărcată – client",
  invoice_issued_client: "Factură emisă – client",
  invoice_due_client: "Factură scadentă – client",
  docs_received_carrier: "Primire documente – transportator",
  docs_missing_carrier: "Documente lipsă – transportator",
  invoice_paid_carrier: "Factură achitată – transportator",
  offer_client: "Ofertă – client",
  terms_carrier: "Termeni și condiții – comandă transportator",
  terms_client: "Termeni și condiții – confirmare client",
} as const;
export type TemplateKey = keyof typeof TEMPLATE_KEYS;
export const TEMPLATE_LANGS = { ro: "Română", en: "Engleză", es: "Spaniolă", de: "Germană", fr: "Franceză" } as const;
export type TemplateData = { key: TemplateKey; lang: keyof typeof TEMPLATE_LANGS; subject?: string; body: string };

/* ───────────────────────── Helpers ───────────────────────── */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function vatOf(key: VatKey | string | undefined): { rate: number; code: string; label: string } {
  const v = VAT_CODES.find((x) => x.key === key) ?? VAT_CODES[0];
  return { rate: v.rate, code: v.code, label: v.label };
}

export function invoiceTotals(lines: Pick<InvoiceLine, "quantity" | "price" | "vatKey">[], discount?: { mode: "percent" | "fixed"; value: number }) {
  let net = 0;
  let vat = 0;
  for (const l of lines) {
    const lineNet = round2((l.quantity || 0) * (l.price || 0));
    net += lineNet;
    vat += round2((lineNet * vatOf(l.vatKey).rate) / 100);
  }
  if (discount && discount.value > 0 && net > 0) {
    const cut = discount.mode === "percent" ? round2((net * discount.value) / 100) : Math.min(discount.value, net);
    const ratio = (net - cut) / net;
    net = net - cut;
    vat = vat * ratio;
  }
  return { net: round2(net), vat: round2(vat), total: round2(net + vat) };
}

export function simpleTotals(lines: { quantity: number; price: number; vatRate: number }[], discount?: { mode: "percent" | "fixed"; value: number }) {
  let net = 0;
  let vat = 0;
  for (const l of lines) {
    const lineNet = round2((l.quantity || 0) * (l.price || 0));
    net += lineNet;
    vat += round2((lineNet * (l.vatRate || 0)) / 100);
  }
  if (discount && discount.value > 0 && net > 0) {
    const cut = discount.mode === "percent" ? round2((net * discount.value) / 100) : Math.min(discount.value, net);
    const ratio = (net - cut) / net;
    net -= cut;
    vat *= ratio;
  }
  return { net: round2(net), vat: round2(vat), total: round2(net + vat) };
}

export const addDays = (isoDate: string, days: number) => {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (days || 0));
  return d.toISOString().slice(0, 10);
};

export const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bucharest" });

/** Profit per order in the order currency (only when client and carrier currencies match; else null). */
export function orderMargin(o: Pick<OrderData, "client" | "carrier" | "extraCosts" | "transportType">) {
  const revenue = (o.client.price ?? 0) + (o.extraCosts ?? []).filter((c) => c.side === "client" && c.currency === o.client.currency).reduce((s, c) => s + c.amount, 0);
  const ownFleet = o.transportType === "road_own_fleet";
  const cost = ownFleet ? 0 : (o.carrier.price ?? 0) + (o.extraCosts ?? []).filter((c) => c.side === "carrier" && c.currency === o.carrier.currency).reduce((s, c) => s + c.amount, 0);
  if (!ownFleet && o.carrier.price != null && o.client.currency !== o.carrier.currency) return null;
  const margin = round2(revenue - cost);
  return { revenue: round2(revenue), cost: round2(cost), margin, percent: revenue > 0 ? round2((margin / revenue) * 100) : 0, currency: o.client.currency };
}

export const routeLabel = (stops: Pick<Stop, "kind" | "city" | "country" | "postalCode">[]) => {
  const first = stops.find((s) => s.kind === "load");
  const last = [...stops].reverse().find((s) => s.kind === "unload");
  const f = (s?: Pick<Stop, "city" | "country" | "postalCode">) => (s ? `${s.city}${s.country ? ` (${s.country})` : ""}` : "—");
  return { from: f(first), to: f(last) };
};
