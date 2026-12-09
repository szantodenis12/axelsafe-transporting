/** Default e-mail templates and terms & conditions (ro + en). Used by "Generează șabloanele implicite". */
import type { TemplateKey } from "@/lib/tms/kinds";

export const TEMPLATE_VARIABLES: { name: string; label: string }[] = [
  { name: "{NR_COMANDA}", label: "Numărul comenzii" },
  { name: "{REF_CLIENT}", label: "Referința clientului" },
  { name: "{RUTA}", label: "Ruta (încărcare → descărcare)" },
  { name: "{NR_AUTO}", label: "Număr auto / remorcă" },
  { name: "{DATA_INCARCARE}", label: "Data încărcării" },
  { name: "{DATA_DESCARCARE}", label: "Data descărcării" },
  { name: "{CLIENT}", label: "Denumirea clientului" },
  { name: "{TRANSPORTATOR}", label: "Denumirea transportatorului" },
  { name: "{NR_FACTURA}", label: "Seria și numărul facturii" },
  { name: "{SUMA}", label: "Suma, cu moneda" },
  { name: "{SCADENTA}", label: "Data scadenței" },
  { name: "{FIRMA}", label: "Denumirea firmei noastre" },
];

type Tpl = { subject?: string; body: string };
type Lang = "ro" | "en";

const sign = { ro: "\n\nCu stimă,\n{FIRMA}", en: "\n\nKind regards,\n{FIRMA}" };

const MAILS: Record<Exclude<TemplateKey, "terms_carrier" | "terms_client">, Record<Lang, Tpl>> = {
  order_carrier: {
    ro: { subject: "Comandă transport {NR_COMANDA} – {RUTA}", body: "Bună ziua,\n\nVă transmitem atașat comanda de transport {NR_COMANDA} pentru ruta {RUTA}.\n\nÎncărcare: {DATA_INCARCARE}\nDescărcare: {DATA_DESCARCARE}\nAuto: {NR_AUTO}\n\nVă rugăm să confirmați comanda prin semnătură și ștampilă și să ne returnați documentul în maximum 1 oră. Vă rugăm să menționați numărul comenzii pe factură și pe CMR." + sign.ro },
    en: { subject: "Transport order {NR_COMANDA} – {RUTA}", body: "Hello,\n\nPlease find attached transport order {NR_COMANDA} for the route {RUTA}.\n\nLoading: {DATA_INCARCARE}\nUnloading: {DATA_DESCARCARE}\nVehicle: {NR_AUTO}\n\nPlease confirm the order by signature and stamp and return the signed document within 1 hour. Please quote the order number on your invoice and on the CMR." + sign.en },
  },
  order_client: {
    ro: { subject: "Confirmare comandă {NR_COMANDA} – {RUTA}", body: "Bună ziua,\n\nVă mulțumim pentru comanda dumneavoastră (ref. {REF_CLIENT}). Confirmăm preluarea transportului {NR_COMANDA}.\n\nRuta: {RUTA}\nÎncărcare: {DATA_INCARCARE}\nDescărcare: {DATA_DESCARCARE}\nAuto: {NR_AUTO}\n\nVă rugăm să semnați și să ștampilați confirmarea atașată și să ne-o returnați. Vă vom ține la curent cu fiecare etapă a transportului." + sign.ro },
    en: { subject: "Order confirmation {NR_COMANDA} – {RUTA}", body: "Hello,\n\nThank you for your order (ref. {REF_CLIENT}). We confirm the transport {NR_COMANDA}.\n\nRoute: {RUTA}\nLoading: {DATA_INCARCARE}\nUnloading: {DATA_DESCARCARE}\nVehicle: {NR_AUTO}\n\nPlease sign and stamp the attached confirmation and return it to us. We will keep you informed at every stage of the transport." + sign.en },
  },
  goods_loaded_client: {
    ro: { subject: "Marfa a fost încărcată – {NR_COMANDA}", body: "Bună ziua,\n\nVă informăm că marfa aferentă comenzii {NR_COMANDA} (ref. {REF_CLIENT}) a fost încărcată pe ruta {RUTA}, în data de {DATA_INCARCARE}.\nAuto: {NR_AUTO}\nDescărcarea este estimată pentru {DATA_DESCARCARE}." + sign.ro },
    en: { subject: "Goods loaded – {NR_COMANDA}", body: "Hello,\n\nWe inform you that the goods for order {NR_COMANDA} (ref. {REF_CLIENT}) were loaded on {DATA_INCARCARE} on the route {RUTA}.\nVehicle: {NR_AUTO}\nUnloading is expected on {DATA_DESCARCARE}." + sign.en },
  },
  goods_unloaded_client: {
    ro: { subject: "Marfa a fost descărcată – {NR_COMANDA}", body: "Bună ziua,\n\nVă informăm că marfa aferentă comenzii {NR_COMANDA} (ref. {REF_CLIENT}) a fost descărcată la destinație ({RUTA}) în data de {DATA_DESCARCARE}.\n\nVă mulțumim pentru colaborare. Factura va fi emisă conform înțelegerii dintre părți." + sign.ro },
    en: { subject: "Goods unloaded – {NR_COMANDA}", body: "Hello,\n\nWe inform you that the goods for order {NR_COMANDA} (ref. {REF_CLIENT}) were unloaded at destination ({RUTA}) on {DATA_DESCARCARE}.\n\nThank you for your cooperation. The invoice will be issued as agreed between the parties." + sign.en },
  },
  invoice_issued_client: {
    ro: { subject: "Factura {NR_FACTURA} – {NR_COMANDA}", body: "Bună ziua,\n\nVă transmitem atașat factura {NR_FACTURA} în valoare de {SUMA}, aferentă comenzii {NR_COMANDA} (ref. {REF_CLIENT}).\nScadența: {SCADENTA}.\n\nVă rugăm să menționați seria și numărul facturii la efectuarea plății." + sign.ro },
    en: { subject: "Invoice {NR_FACTURA} – {NR_COMANDA}", body: "Hello,\n\nPlease find attached invoice {NR_FACTURA} for {SUMA}, related to order {NR_COMANDA} (ref. {REF_CLIENT}).\nDue date: {SCADENTA}.\n\nPlease quote the invoice number when making the payment." + sign.en },
  },
  invoice_due_client: {
    ro: { subject: "Factura {NR_FACTURA} – scadență {SCADENTA}", body: "Bună ziua,\n\nVă reamintim că factura {NR_FACTURA}, în valoare de {SUMA}, are scadența în data de {SCADENTA}.\nDacă ați efectuat deja plata, vă rugăm să ignorați acest mesaj și să ne transmiteți dovada plății.\n\nVă mulțumim pentru înțelegere." + sign.ro },
    en: { subject: "Invoice {NR_FACTURA} – due {SCADENTA}", body: "Hello,\n\nThis is a reminder that invoice {NR_FACTURA} for {SUMA} is due on {SCADENTA}.\nIf you have already paid, please disregard this message and send us the proof of payment.\n\nThank you for your understanding." + sign.en },
  },
  docs_received_carrier: {
    ro: { subject: "Documente primite – {NR_COMANDA}", body: "Bună ziua,\n\nConfirmăm primirea documentelor aferente comenzii {NR_COMANDA} ({RUTA}, auto {NR_AUTO}). Plata se va efectua în termenul stabilit în comandă, după verificarea facturii." + sign.ro },
    en: { subject: "Documents received – {NR_COMANDA}", body: "Hello,\n\nWe confirm receipt of the documents for order {NR_COMANDA} ({RUTA}, vehicle {NR_AUTO}). Payment will be made within the term agreed in the order, after the invoice has been checked." + sign.en },
  },
  docs_missing_carrier: {
    ro: { subject: "Documente lipsă – {NR_COMANDA}", body: "Bună ziua,\n\nPentru comanda {NR_COMANDA} ({RUTA}, auto {NR_AUTO}) nu am primit încă documentele originale (CMR semnat, factura și, după caz, avizele/POD). Vă rugăm să ni le transmiteți cât mai curând.\n\nTermenul de plată începe să curgă de la primirea documentelor complete." + sign.ro },
    en: { subject: "Missing documents – {NR_COMANDA}", body: "Hello,\n\nFor order {NR_COMANDA} ({RUTA}, vehicle {NR_AUTO}) we have not yet received the original documents (signed CMR, invoice and, where applicable, delivery notes/POD). Please send them as soon as possible.\n\nThe payment term starts from receipt of the complete documents." + sign.en },
  },
  invoice_paid_carrier: {
    ro: { subject: "Plată efectuată – {NR_FACTURA}", body: "Bună ziua,\n\nVă informăm că factura {NR_FACTURA}, în valoare de {SUMA}, aferentă comenzii {NR_COMANDA}, a fost achitată.\n\nVă mulțumim pentru colaborare." + sign.ro },
    en: { subject: "Payment made – {NR_FACTURA}", body: "Hello,\n\nWe inform you that invoice {NR_FACTURA} for {SUMA}, related to order {NR_COMANDA}, has been paid.\n\nThank you for your cooperation." + sign.en },
  },
  offer_client: {
    ro: { subject: "Ofertă transport – {RUTA}", body: "Bună ziua,\n\nÎn urma solicitării dumneavoastră, vă transmitem oferta noastră pentru transportul pe ruta {RUTA}.\n\nÎncărcare: {DATA_INCARCARE}\nDescărcare: {DATA_DESCARCARE}\nTarif: {SUMA}\n\nOferta este valabilă 24 de ore, sub rezerva disponibilității vehiculului. Pentru a confirma, răspundeți la acest e-mail." + sign.ro },
    en: { subject: "Transport offer – {RUTA}", body: "Hello,\n\nFollowing your request, please find our offer for the transport on the route {RUTA}.\n\nLoading: {DATA_INCARCARE}\nUnloading: {DATA_DESCARCARE}\nRate: {SUMA}\n\nThis offer is valid for 24 hours, subject to vehicle availability. To confirm, simply reply to this e-mail." + sign.en },
  },
};

const T_CARRIER_RO = `TERMENI ȘI CONDIȚII – COMANDĂ DE TRANSPORT (TRANSPORTATOR)

1. Cadru legal. Transportul se execută în conformitate cu Convenția CMR (Geneva, 1956), cu legislația română și europeană în vigoare și cu prezentele condiții, care fac parte integrantă din comanda de transport.
2. Confirmarea comenzii. Transportatorul confirmă comanda prin semnătură și ștampilă pe toate paginile și o returnează expeditorului în maximum 1 oră de la primire. Lipsa confirmării nu înlătură obligațiile transportatorului dacă acesta a început executarea comenzii.
3. Interdicția subcontractării și a reîncărcării. Transportatorul execută transportul cu mijloacele proprii. Subcontractarea, cedarea comenzii sau reîncărcarea mărfii pe alt vehicul sunt interzise fără acordul scris prealabil al expeditorului. Încălcarea atrage plata unei penalități egale cu valoarea transportului și răspunderea integrală pentru marfă.
4. Verificarea mărfii și a ambalării. Transportatorul este obligat să verifice la încărcare numărul de colete, starea aparentă a mărfii și a ambalajului, precum și corectitudinea asigurării și fixării încărcăturii (centuri, bare, covorașe antiderapante). Rezervele se înscriu în CMR. Vehiculul trebuie să fie curat, uscat, fără mirosuri și cu prelata în stare bună.
5. Asigurarea CMR. Transportatorul declară că deține o asigurare de răspundere civilă CMR valabilă, cu o sumă asigurată adecvată valorii mărfii, și o prezintă la cerere. Transportatorul răspunde pentru pierderea, avarierea sau livrarea cu întârziere a mărfii în limitele legii și ale prezentelor condiții.
6. Staționări. Timpul de încărcare și descărcare este de 24 de ore, gratuit, în Uniunea Europeană. După acest termen, staționarea se plătește numai dacă a fost solicitată și documentată în scris (CMR, ștampila și ora sosirii/plecării) și se comunică expeditorului în 24 de ore de la apariție.
7. Întârzieri și neprezentare. Neprezentarea la încărcare sau întârzierea față de termenul din comandă, din vina transportatorului, dă dreptul expeditorului la penalități de 0,5% din valoarea transportului pe oră de întârziere, până la maximum 100%, precum și la recuperarea prejudiciului suplimentar. În caz de neprezentare, comanda poate fi anulată fără preaviz.
8. Obligația de informare. Transportatorul comunică imediat orice incident, avarie, întârziere sau modificare a traseului și furnizează la cerere poziția vehiculului. Schimbarea șoferului sau a numerelor de înmatriculare se face doar cu acordul expeditorului.
9. Documente și plată. Plata se face în termenul din comandă, calculat de la primirea facturii și a CMR-ului original semnat și ștampilat de destinatar. Factura menționează numărul comenzii. Documentele incomplete sau incorecte suspendă termenul de plată. Compensarea cu eventualele penalități este permisă.
10. Confidențialitate și neconcurență. Transportatorul păstrează confidențialitatea datelor comenzii și nu are dreptul să contacteze clientul final al expeditorului, direct sau indirect, în vederea unor transporturi viitoare, pe durata colaborării și 24 de luni după încheierea ei. Încălcarea se sancționează cu o penalitate egală cu 20% din valoarea transportului pentru fiecare caz.
11. Forță majoră. Părțile nu răspund pentru neexecutarea cauzată de forță majoră, cu condiția notificării în 24 de ore și a dovedirii evenimentului.
12. Legea aplicabilă și litigii. Prezenta comandă este supusă legii române. Litigiile se soluționează amiabil, iar în caz contrar de instanțele române competente de la sediul expeditorului.`;

const T_CARRIER_EN = `TERMS AND CONDITIONS – TRANSPORT ORDER (CARRIER)

1. Legal framework. The transport is performed in accordance with the CMR Convention (Geneva, 1956), applicable Romanian and European law and these conditions, which form an integral part of the transport order.
2. Confirmation. The carrier confirms the order by signature and stamp on every page and returns it to the forwarder within 1 hour of receipt. Failure to confirm does not release the carrier from its obligations once execution has started.
3. No subcontracting or reloading. The carrier performs the transport with its own means. Subcontracting, assigning the order or reloading the goods onto another vehicle is prohibited without the forwarder's prior written consent. A breach entails a penalty equal to the transport price and full liability for the goods.
4. Checking of goods and securing. At loading the carrier must check the number of packages, the apparent condition of the goods and packaging, and that the load is properly secured (straps, bars, anti-slip mats). Reservations must be entered on the CMR. The vehicle must be clean, dry, odour-free and its tarpaulin in good condition.
5. CMR insurance. The carrier declares that it holds valid CMR liability insurance with a sum insured adequate to the value of the goods, and presents it on request. The carrier is liable for loss, damage and delay within the limits of the law and these conditions.
6. Waiting time. Loading and unloading time is 24 hours free of charge within the European Union. Beyond that, waiting time is payable only if it was requested and documented in writing (CMR, stamp and arrival/departure times) and notified to the forwarder within 24 hours.
7. Delay and no-show. A no-show at loading, or a delay against the schedule in the order caused by the carrier, entitles the forwarder to a penalty of 0.5% of the transport price per hour of delay, up to 100%, plus recovery of any further damage. In case of a no-show the order may be cancelled without notice.
8. Duty to inform. The carrier reports immediately any incident, damage, delay or change of route and provides the vehicle position on request. Changing the driver or the plate numbers requires the forwarder's agreement.
9. Documents and payment. Payment is made within the term stated in the order, counted from receipt of the invoice and the original CMR signed and stamped by the consignee. The invoice must quote the order number. Incomplete or incorrect documents suspend the payment term. Set-off against penalties is permitted.
10. Confidentiality and non-solicitation. The carrier keeps the order data confidential and may not contact the forwarder's end customer, directly or indirectly, for future transports, during the cooperation and for 24 months after it ends. A breach is sanctioned by a penalty of 20% of the transport price per case.
11. Force majeure. Neither party is liable for non-performance caused by force majeure, provided it is notified within 24 hours and proven.
12. Governing law and jurisdiction. This order is governed by Romanian law. Disputes are settled amicably and, failing that, by the competent Romanian courts at the forwarder's registered office.`;

const T_CLIENT_RO = `TERMENI ȘI CONDIȚII – CONFIRMARE COMANDĂ (CLIENT)

1. Cadru legal. Serviciile de transport se prestează în conformitate cu Convenția CMR (Geneva, 1956), cu legislația română și europeană în vigoare și cu prezentele condiții, care fac parte din confirmarea comenzii.
2. Confirmarea comenzii. Clientul confirmă comanda prin semnătură și ștampilă și o returnează în maximum 1 oră de la primire. Executarea comenzii începe la primirea confirmării sau la acceptarea tacită prin punerea mărfii la dispoziție.
3. Datele mărfii. Clientul răspunde pentru exactitatea datelor comunicate (natura, greutatea, dimensiunile, clasa ADR, cerințele de temperatură) și pentru ambalarea corespunzătoare. Mărfurile periculoase și cele cu cerințe speciale se declară la comandă.
4. Încărcare și descărcare. Clientul asigură accesul vehiculului și operațiunile de încărcare/descărcare în programul stabilit. Timpul gratuit este de 24 de ore în Uniunea Europeană; staționările ulterioare se facturează suplimentar, pe baza CMR-ului ștampilat cu orele de sosire și plecare.
5. Răspundere. Răspunderea pentru marfă este cea prevăzută de Convenția CMR, în limitele ei. Pentru mărfuri de valoare ridicată, clientul poate solicita în scris o asigurare suplimentară a mărfii, pe cheltuiala sa.
6. Reclamații. Rezervele privind marfa se înscriu în CMR la predare. Reclamațiile ulterioare se comunică în scris în termenele Convenției CMR (7 zile pentru daune neaparente, 21 de zile pentru întârziere).
7. Modificări și anulări. Modificarea sau anularea comenzii cu mai puțin de 24 de ore înainte de încărcare, precum și neprezentarea mărfii la încărcare, dau dreptul la o taxă egală cu 50% din prețul transportului, plus costurile suportate de transportator.
8. Preț și plată. Prețul este cel din comandă, fără TVA, dacă nu se prevede altfel. Plata se face prin transfer bancar în termenul convenit, calculat de la data facturii, în moneda facturii. Pentru întârzieri se aplică penalități de 0,1% pe zi din suma datorată.
9. Drept de retenție. Expeditorul are drept de retenție asupra mărfii pentru sumele scadente și neachitate care decurg din transport, în limitele legii.
10. Confidențialitate și neconcurență. Părțile păstrează confidențialitatea informațiilor comerciale. Clientul nu va contacta transportatorii indicați de expeditor în scopul de a-i angaja direct pentru aceeași relație comercială, pe durata colaborării și 24 de luni după încheierea ei.
11. Forță majoră. Niciuna dintre părți nu răspunde pentru neexecutarea cauzată de forță majoră, cu notificare în 24 de ore.
12. Legea aplicabilă și litigii. Prezenta confirmare este supusă legii române. Litigiile se soluționează amiabil, iar în caz contrar de instanțele române competente de la sediul expeditorului.`;

const T_CLIENT_EN = `TERMS AND CONDITIONS – ORDER CONFIRMATION (CLIENT)

1. Legal framework. Transport services are provided in accordance with the CMR Convention (Geneva, 1956), applicable Romanian and European law and these conditions, which form part of the order confirmation.
2. Confirmation. The client confirms the order by signature and stamp and returns it within 1 hour of receipt. Execution starts on receipt of the confirmation or on tacit acceptance by making the goods available.
3. Goods data. The client is responsible for the accuracy of the data provided (nature, weight, dimensions, ADR class, temperature requirements) and for adequate packaging. Dangerous goods and goods with special requirements must be declared when ordering.
4. Loading and unloading. The client provides vehicle access and carries out loading/unloading during the agreed hours. Free time is 24 hours in the European Union; further waiting time is invoiced separately, based on the CMR stamped with arrival and departure times.
5. Liability. Liability for the goods is as provided by the CMR Convention, within its limits. For high-value goods the client may request additional cargo insurance in writing, at its own expense.
6. Claims. Reservations about the goods are entered on the CMR at delivery. Later claims are notified in writing within the CMR time limits (7 days for non-apparent damage, 21 days for delay).
7. Changes and cancellations. Changing or cancelling the order less than 24 hours before loading, or failing to present the goods for loading, entitles us to a fee of 50% of the transport price plus the costs incurred by the carrier.
8. Price and payment. The price is as stated in the order, excluding VAT unless otherwise stated. Payment is made by bank transfer within the agreed term, counted from the invoice date, in the invoice currency. Late payment bears a penalty of 0.1% per day of the amount due.
9. Lien. The forwarder has a lien on the goods for due and unpaid amounts arising from the transport, within the limits of the law.
10. Confidentiality and non-solicitation. The parties keep commercial information confidential. The client will not contact the carriers nominated by the forwarder in order to hire them directly for the same commercial relationship, during the cooperation and for 24 months after it ends.
11. Force majeure. Neither party is liable for non-performance caused by force majeure, notified within 24 hours.
12. Governing law and jurisdiction. This confirmation is governed by Romanian law. Disputes are settled amicably and, failing that, by the competent Romanian courts at the forwarder's registered office.`;

export const DEFAULT_TEMPLATES: Record<TemplateKey, Record<Lang, Tpl>> = {
  ...MAILS,
  terms_carrier: { ro: { body: T_CARRIER_RO }, en: { body: T_CARRIER_EN } },
  terms_client: { ro: { body: T_CLIENT_RO }, en: { body: T_CLIENT_EN } },
};
