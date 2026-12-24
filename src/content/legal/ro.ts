/**
 * PAGINI LEGALE (RO): versiune aprobată de AXEL SAFE TRANSPORTING, revizia 24.12.2026.
 * Identificatorii verificați vin din companyData; nimic de aici nu afirmă fapte care nu sunt în acel fișier.
 * Section `id`s are identical to en.ts.
 */
import { factL } from "@/content/facts";
import { companyData, fact } from "@/content/companyData";
import type { LegalDoc } from "./en";

const office = factL("registeredOffice", "ro");
const legalName = fact("legalName");
const addressLine = `${office.street}, ${office.postalCode} ${office.city}, ${office.county}, ${office.country}`;
const UPDATED = "24.12.2026";

const controllerTable = [
  ["Operator de date", legalName],
  ["Sediul social", addressLine],
  ["Nr. Registrul Comerțului", fact("registrationNumber")],
  ["Cod fiscal / TVA", fact("vatNumber")],
  ["E-mail pentru date personale", companyData.email.value],
] as const;

export const privacyPolicy: LegalDoc = {
  key: "privacy",
  eyebrow: "LEGAL / CONFIDENȚIALITATE",
  title: "Politica de confidențialitate",
  description: `Ce date personale colectează ${legalName} prin acest site, de ce, cât timp le păstrează și ce drepturi ai, conform Regulamentului (UE) 2016/679 (GDPR).`,
  status: `Ultima actualizare: ${UPDATED}`,
  sections: [
    {
      id: "controller",
      title: "Cine suntem",
      blocks: [
        {
          type: "p",
          text: `${legalName} („AXEL SAFE TRANSPORTING”, „noi”) este operatorul datelor personale pe care ni le trimiți prin acest site. Organizăm transport rutier de marfă prin transportatori independenți.`,
        },
        { type: "table", rows: controllerTable },
        {
          type: "p",
          text: "Nu am desemnat un responsabil cu protecția datelor (DPO). Pentru orice întrebare despre datele tale, scrie-ne la adresa de e-mail de mai sus.",
        },
      ],
    },
    {
      id: "data-we-collect",
      title: "Ce date colectăm",
      blocks: [
        { type: "p", text: "Colectăm doar datele pe care ni le trimiți tu: prin formularele de pe site, pe e-mail, la telefon sau pe WhatsApp." },
        {
          type: "list",
          items: [
            "Solicitarea completă de transport: numele firmei, persoana de contact, adresa de e-mail, numărul de telefon, locul de încărcare și de livrare, descrierea mărfii, greutatea și dimensiunile aproximative, datele dorite și alte cerințe.",
            "Cererea rapidă: numele, telefonul, locul de încărcare, destinația și informațiile suplimentare.",
            "Solicitarea de apel: numele, telefonul și intervalul în care preferi să te sunăm.",
            "Formularul pentru transportatori: numele firmei, CUI-ul, persoana de contact, adresa de e-mail, telefonul, țara de înregistrare, numărul și tipurile de vehicule, zonele și rutele pe care lucrezi, numărul licenței de transport, dacă ai asigurare CMR valabilă și alte informații pe care alegi să ni le dai.",
            "Date tehnice trimise odată cu formularul: pagina de pe care ai trimis cererea, parametrii de campanie din link (UTM), limba site-ului, tipul de browser, data și ora la care ți-ai dat acordul și o amprentă criptată (hash) a adresei IP. Adresa IP nu o păstrăm în clar.",
            "Jurnalele serverului: furnizorul care găzduiește site-ul poate înregistra, pentru securitate și funcționare, adresa IP și ora accesării.",
          ],
        },
        {
          type: "p",
          text: "Dacă ești transportator, verificăm și informații publice despre firma ta (de exemplu în baza de date ANAF), iar înainte de prima cursă confirmăm asigurarea CMR direct la asigurator.",
        },
        { type: "p", text: "Te rugăm să nu ne trimiți prin formulare date sensibile, de exemplu despre sănătate. Formularele sunt pentru cereri de transport între firme." },
      ],
    },
    {
      id: "purposes",
      title: "De ce folosim datele și pe ce temei legal",
      blocks: [
        {
          type: "table",
          rows: [
            ["Să îți răspundem la cerere și să îți trimitem o ofertă", "Demersuri făcute la cererea ta înainte de un contract (art. 6 alin. (1) lit. b) GDPR) și interesul nostru legitim de a răspunde cererilor primite de la firme (art. 6 alin. (1) lit. f))"],
            ["Să te sunăm, dacă ne-ai cerut un apel", "Demersuri făcute la cererea ta înainte de un contract (art. 6 alin. (1) lit. b))"],
            ["Să evaluăm și să verificăm o colaborare cu firma ta de transport", "Demersuri înainte de un contract (art. 6 alin. (1) lit. b)) și interesul nostru legitim de a lucra doar cu transportatori verificați (art. 6 alin. (1) lit. f))"],
            ["Să organizăm și să coordonăm o cursă confirmată", "Executarea contractului (art. 6 alin. (1) lit. b))"],
            ["Să ținem evidența contabilă și fiscală", "Obligație legală (art. 6 alin. (1) lit. c)), conform legislației din România"],
            ["Să vedem din ce pagini și campanii vin cererile", "Interes legitim (art. 6 alin. (1) lit. f))"],
            ["Să înțelegem cum este folosit site-ul (Google Analytics 4), doar dacă accepți cookie-urile de analiză", "Consimțământul tău, pe care îl poți retrage oricând din „Setări cookie-uri”."],
            ["Să măsurăm eficiența reclamelor noastre (Meta Pixel), doar dacă accepți cookie-urile de marketing", "Consimțământul tău (art. 6 alin. (1) lit. a) GDPR și art. 4 alin. (5) din Legea nr. 506/2004). Îl poți retrage oricând din „Setări cookie-uri”, din subsolul site-ului"],
            ["Să protejăm site-ul de abuzuri și de trimiteri automate", "Interes legitim (art. 6 alin. (1) lit. f))"],
          ],
        },
        {
          type: "p",
          text: "Nu îți trimitem newslettere sau e-mailuri de marketing pe baza datelor din formulare. Nu luăm decizii automate care să aibă efecte juridice asupra ta.",
        },
      ],
    },
    {
      id: "recipients",
      title: "Cine mai vede datele",
      blocks: [
        { type: "p", text: "Cererile tale le văd colegii din echipa AXEL SAFE TRANSPORTING care se ocupă de ele. Mai departe, le transmitem doar cât e nevoie:" },
        {
          type: "list",
          items: [
            "Transportatorului care face cursa: doar datele de contact și detaliile necesare pentru încărcare și livrare, după ce ai confirmat transportul.",
            "Furnizorilor noștri tehnici: firma care găzduiește site-ul, furnizorul bazei de date în care se salvează cererile și serviciul de e-mail prin care echipa e anunțată de o cerere nouă. Ei lucrează doar după instrucțiunile noastre, pe bază de contract.",
            "Resend, Inc. (SUA), serviciul de livrare a e-mailurilor care trimite către biroul nostru cererile completate în formulare. Datele sunt transferate în Statele Unite pe baza clauzelor contractuale standard.",
            "Contabilului, avocatului sau autorităților publice, atunci când legea ne obligă.",
            "Furnizorilor de instrumente de măsurare, doar dacă accepți cookie-urile de marketing: Meta Platforms Ireland Ltd. (Meta Pixel), pentru măsurarea eficienței reclamelor, și Google Ireland Ltd. (Google Tag Manager, containerul care pornește etichetele numai în funcție de alegerea ta). Fiecare își prelucrează datele conform propriei politici de confidențialitate (https://www.facebook.com/privacy/policy/).",
            "Google Ireland Ltd. (Google Analytics 4, doar cu acordul pentru analiză; Google Ads, doar cu acordul pentru marketing). Google poate transfera date către Statele Unite, pe baza EU-US Data Privacy Framework. Detalii: https://policies.google.com/privacy",
          ],
        },
        {
          type: "p",
          text: "Dacă ne scrii pe WhatsApp, mesajele trec prin serviciul WhatsApp (Meta Platforms), conform regulilor lor de confidențialitate.",
        },
        { type: "p", text: "Nu vindem și nu închiriem datele tale nimănui." },
      ],
    },
    {
      id: "transfers",
      title: "Transferuri în afara UE/SEE",
      blocks: [
        {
          type: "p",
          text: "Unii furnizori tehnici pot avea servere sau personal în afara Spațiului Economic European. În acest caz, transferul se face doar pe baza unei decizii de adecvare a Comisiei Europene (de exemplu EU-US Data Privacy Framework) sau a clauzelor contractuale standard aprobate de Comisie. Ne poți cere o copie a garanțiilor aplicabile. Dacă accepți cookie-urile de marketing, Meta Platforms Ireland Ltd. poate transfera datele colectate de Meta Pixel către Statele Unite, pe baza EU-US Data Privacy Framework.",
        },
      ],
    },
    {
      id: "retention",
      title: "Cât timp păstrăm datele",
      blocks: [
        {
          type: "list",
          items: [
            "Cererile care nu ajung la o cursă sau la o colaborare: 12 luni de la ultimul contact, apoi le ștergem.",
            "Cererile care ajung la o cursă sau la o colaborare: pe durata colaborării și încă 3 ani după aceea, cât durează termenul general de prescripție pentru eventuale pretenții.",
            "Documentele contabile și fiscale: cât cere legislația contabilă și fiscală din România.",
            "Jurnalele serverului: o perioadă scurtă, stabilită de furnizorul de găzduire.",
          ],
        },
      ],
    },
    {
      id: "rights",
      title: "Drepturile tale",
      blocks: [
        { type: "p", text: "Conform GDPR, ai dreptul:" },
        {
          type: "list",
          items: [
            "să afli ce date avem despre tine și să primești o copie a lor;",
            "să ne ceri să corectăm datele greșite sau să le completăm;",
            "să ne ceri să ștergem datele, când nu mai avem un motiv legal să le păstrăm;",
            "să ne ceri să restricționăm folosirea lor, în situațiile de la art. 18 GDPR;",
            "să primești datele pe care ni le-ai dat într-un format ușor de transferat, când le folosim pe baza unui contract sau a acordului tău;",
            "să te opui oricând folosirii datelor pe baza interesului nostru legitim;",
            "să îți retragi oricând acordul, când folosirea datelor se bazează pe acord, fără să afecteze ce s-a făcut înainte.",
          ],
        },
        {
          type: "p",
          text: "Ca să îți exerciți aceste drepturi, scrie-ne la adresa de e-mail din secțiunea 1. Răspunsul e gratuit și îl primești în cel mult o lună. Pentru cererile complicate, termenul se poate prelungi cu încă două luni, dar te anunțăm. Putem să îți cerem să îți confirmi identitatea.",
        },
        {
          type: "p",
          text: "Dacă nu ești mulțumit de cum folosim datele tale, poți depune o plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal (ANSPDCP), B-dul G-ral. Gheorghe Magheru 28-30, Sector 1, 010336 București, www.dataprotection.ro.",
        },
      ],
    },
    {
      id: "security",
      title: "Cum protejăm datele",
      blocks: [
        {
          type: "list",
          items: [
            "Site-ul folosește conexiune criptată (HTTPS).",
            "Adresa IP nu se salvează în clar, ci doar ca amprentă criptată.",
            "La cereri au acces doar colegii care se ocupă de ele, fiecare cu contul și parola lui.",
            "Limităm numărul de trimiteri prin formulare, ca să oprim abuzurile.",
          ],
        },
        { type: "p", text: "Nicio transmisie prin internet nu e sigură 100%, dar luăm măsurile potrivite pentru riscurile reale." },
      ],
    },
    {
      id: "changes",
      title: "Modificări",
      blocks: [
        {
          type: "p",
          text: "Putem actualiza această politică atunci când schimbăm felul în care folosim datele sau când se schimbă legea. Varianta în vigoare e mereu pe această pagină, cu data ultimei actualizări sus.",
        },
      ],
    },
  ],
};

export const cookiePolicy: LegalDoc = {
  key: "cookies",
  eyebrow: "LEGAL / COOKIE-URI",
  title: "Politica de cookie-uri",
  description: `Ce cookie-uri folosește site-ul ${legalName}, ce alegeri îți oferim prin bannerul de cookie-uri și cum îți poți schimba oricând decizia.`,
  status: `Ultima actualizare: ${UPDATED}`,
  sections: [
    {
      id: "what-are-cookies",
      title: "Ce sunt cookie-urile",
      blocks: [
        {
          type: "p",
          text: "Cookie-urile sunt fișiere mici pe care un site le salvează în browserul tău. Tehnologiile asemănătoare, cum ar fi stocarea locală (local storage), fac cam același lucru. Pagina aceasta le acoperă pe toate.",
        },
      ],
    },
    {
      id: "cookies-we-use",
      title: "Ce cookie-uri folosește acest site",
      blocks: [
        { type: "p", text: "Paginile publice ale site-ului pornesc cu toate cookie-urile opționale oprite. La prima vizită îți afișăm un banner, iar cookie-urile de analiză și de marketing se activează doar dacă le accepți. Cookie-urile strict necesare nu cer acord." },
        {
          type: "table",
          rows: [
            ["axel_consent (stocare locală, necesar)", "Ține minte alegerea ta privind cookie-urile (categoriile acceptate, versiunea și data). Rămâne în browser 6 luni, apoi te întrebăm din nou. Este strict necesar și nu conține date personale."],
            ["axel_admin_session (doar pentru echipă)", "Se salvează numai când un coleg AXEL SAFE TRANSPORTING intră în zona internă de administrare. Ține sesiunea deschisă cel mult 12 ore și se șterge la ieșirea din cont. Este strict necesar, deci nu cere acord (art. 4 alin. (5) din Legea nr. 506/2004). Vizitatorii site-ului nu îl primesc."],
            ["_fbp (Meta Pixel, marketing)", "Cookie propriu setat de Meta Pixel pe acest site, doar dacă accepți cookie-urile de marketing. Identifică browserul ca să măsurăm reclamele. Durată: 90 de zile. Furnizor: Meta Platforms Ireland Ltd."],
            ["fr (Meta, marketing)", "Setat de Meta pe domeniul facebook.com, doar dacă accepți cookie-urile de marketing și Meta Pixel este activ. Folosit pentru măsurarea și livrarea reclamelor. Durată: 90 de zile. Furnizor: Meta Platforms Ireland Ltd."],
            ["_ga (Google Analytics, analiză)", "Cookie propriu, setat doar dacă accepți cookie-urile de analiză. Deosebește un vizitator de altul, ca să vedem câte persoane folosesc site-ul și ce pagini citesc. Durată: 2 ani. Furnizor: Google Ireland Ltd."],
            ["_ga_HSDY628P39 (Google Analytics, analiză)", "Cookie propriu, setat doar dacă accepți cookie-urile de analiză. Păstrează starea vizitei curente. Durată: 2 ani. Furnizor: Google Ireland Ltd."],
            ["_gcl_au (Google Ads, marketing)", "Cookie propriu, setat doar dacă accepți cookie-urile de marketing. Ne arată dacă o cerere a venit dintr-o reclamă Google. Durată: 90 de zile. Furnizor: Google Ireland Ltd."],
            ["Google Tag Manager", "Este containerul care încarcă etichetele (de exemplu Meta Pixel) numai în funcție de alegerea ta. Google Tag Manager în sine nu setează cookie-uri. Furnizor: Google Ireland Ltd."],
            ["Protecția formularelor", "Se face pe server, fără cookie-uri în browserul tău."],
            ["Fonturi", "Le încărcăm de pe serverul nostru, nu de la Google, așa că deschiderea paginii nu trimite date către Google Fonts."],
            ["Butonul WhatsApp", "E doar un link. WhatsApp poate seta cookie-uri abia după ce dai click și ajungi pe site-ul sau în aplicația lor, conform regulilor WhatsApp."],
          ],
        },
        { type: "p", text: "Nu folosim cookie-uri de rețele sociale pentru profilare în afara celor de mai sus. Pentru analiză folosim Google Analytics 4, care pornește doar dacă accepți cookie-urile de analiză. Datele despre vizite se păstrează 14 luni." },
      ],
    },
    {
      id: "consent",
      title: "Bannerul de cookie-uri și alegerea ta",
      blocks: [
        { type: "p", text: "La prima vizită vezi un banner cu trei opțiuni: „Accept toate”, „Refuz” și „Setări”. „Accept toate” și „Refuz” au aceeași importanță, iar în „Setări” poți alege separat categoriile Analitice și Marketing. Categoria Necesare este mereu activă." },
        {
          type: "list",
          items: [
            "Până nu alegi, niciun cookie de analiză sau de marketing nu este setat, iar etichetele de măsurare (inclusiv Meta Pixel) nu pornesc.",
            "Alegerea ta este salvată 6 luni în browser; după acest termen, sau dacă schimbăm lista de cookie-uri, te întrebăm din nou.",
            "Poți schimba sau retrage oricând alegerea din linkul „Setări cookie-uri” din subsolul fiecărei pagini. Retragerea e la fel de ușoară ca acordul.",
          ],
        },
        { type: "p", text: "Dacă accepți cookie-urile de marketing, Meta Pixel (Meta Platforms Ireland Ltd.) măsoară vizitele pe site, trimiterea unui formular și click-urile pe telefon, e-mail sau WhatsApp, ca să putem evalua eficiența reclamelor. Nu trimitem către Meta numele, e-mailul sau telefonul tău din formulare. Detalii despre prelucrările Meta: https://www.facebook.com/privacy/policy/. Datele pot fi transferate în SUA pe baza EU-US Data Privacy Framework." },
      ],
    },
    {
      id: "managing",
      title: "Cum controlezi cookie-urile",
      blocks: [
        { type: "p", text: "Pe lângă „Setări cookie-uri” din subsol, poți vedea, bloca sau șterge cookie-urile din setările browserului. Chrome, Firefox, Safari și Edge au pagini de ajutor care arată exact cum. Dacă blochezi cookie-urile necesare, site-ul tău va funcționa în continuare, dar bannerul te va întreba din nou la fiecare vizită." },
      ],
    },
    {
      id: "contact",
      title: "Contact",
      blocks: [
        { type: "p", text: `Pentru întrebări despre cookie-uri, scrie-ne la ${companyData.email.value} sau pe adresa ${legalName}, ${addressLine}.` },
        { type: "p", text: "Despre cum folosim datele personale în general, găsești detalii în Politica de confidențialitate." },
      ],
    },
  ],
};

export const termsOfUse: LegalDoc = {
  key: "terms",
  eyebrow: "LEGAL / TERMENI",
  title: "Termeni de utilizare",
  description: `Condițiile în care acest site este pus la dispoziție de ${legalName}`,
  status: `Ultima actualizare: ${UPDATED}`,
  sections: [
    {
      id: "operator",
      title: "Operatorul site-ului",
      blocks: [
        { type: "p", text: `Acest site este operat de ${legalName}, societate înregistrată în România.` },
        { type: "table", rows: controllerTable.slice(0, 4) },
      ],
    },
    {
      id: "informational",
      title: "Caracterul informativ al site-ului",
      blocks: [
        {
          type: "p",
          text: "Conținutul acestui site descrie în termeni generali serviciile AXEL SAFE TRANSPORTING. Este furnizat exclusiv cu titlu informativ și nu constituie o ofertă, o cotație sau un angajament de a organiza un transport.",
        },
        {
          type: "p",
          text: "Trimiterea unei solicitări prin site nu dă naștere unui contract. Un transport sau un parteneriat cu un transportator există numai după ce condițiile sale au fost confirmate în scris (inclusiv prin e-mail) de AXEL SAFE TRANSPORTING.",
        },
        {
          type: "p",
          text: "AXEL SAFE TRANSPORTING organizează transportul prin transportatori independenți. Nu operează o flotă proprie și nu efectuează ea însăși transportul mărfurilor. Drepturile și obligațiile aferente unui anumit transport sunt prevăzute în documentele stabilite de comun acord pentru transportul respectiv.",
        },
      ],
    },
    {
      id: "use",
      title: "Utilizare acceptabilă",
      blocks: [
        {
          type: "list",
          items: [
            "Utilizați formularele numai pentru solicitări comerciale reale.",
            "Nu transmiteți informații false, înșelătoare sau ilegale și nici informații despre terți fără a avea dreptul să o faceți.",
            "Nu încercați să afectați funcționarea sau securitatea site-ului și nu îl accesați prin mijloace automate, în afara indexării obișnuite de către motoarele de căutare.",
          ],
        },
      ],
    },
    {
      id: "ip",
      title: "Proprietate intelectuală",
      blocks: [
        {
          type: "p",
          text: `Textele, elementele grafice, logourile și fotografiile de pe acest site aparțin ${legalName} sau sunt folosite sub licență. Puteți consulta și tipări paginile pentru uzul intern al companiei pe care o reprezentați. Orice altă reproducere necesită acordul nostru scris prealabil.`,
        },
      ],
    },
    {
      id: "liability",
      title: "Răspundere",
      blocks: [
        {
          type: "p",
          text: "Depunem eforturi ca site-ul să fie corect și disponibil, dar nu garantăm că este lipsit de erori sau de întreruperi. În limitele permise de lege, AXEL SAFE TRANSPORTING nu răspunde pentru pierderile rezultate din încrederea acordată conținutului site-ului sau din indisponibilitatea sa temporară.",
        },
        { type: "p", text: "Nimic din acești termeni nu limitează răspunderea care nu poate fi limitată potrivit legii române." },
        { type: "p", text: "Linkurile către site-uri ale terților sunt oferite pentru comoditate; nu răspundem pentru conținutul acestora." },
      ],
    },
    {
      id: "privacy",
      title: "Date cu caracter personal și cookie-uri",
      blocks: [{ type: "p", text: "Prelucrarea datelor cu caracter personal prin acest site este descrisă în Politica de confidențialitate. Utilizarea cookie-urilor este descrisă în Politica de cookie-uri." }],
    },
    {
      id: "law",
      title: "Legea aplicabilă și litigii",
      blocks: [
        {
          type: "p",
          text: `Acești termeni sunt guvernați de legea română. Litigiile legate de utilizarea acestui site sunt de competența instanțelor competente din România, fără a aduce atingere normelor imperative care dau consumatorilor sau altor părți dreptul la o altă instanță.`,
        },
      ],
    },
    {
      id: "changes",
      title: "Modificări",
      blocks: [{ type: "p", text: "Putem actualiza acești termeni din când în când. Versiunea publicată pe această pagină se aplică de la data ultimei sale actualizări." }],
    },
  ],
};

export const legalDocs = { privacy: privacyPolicy, cookies: cookiePolicy, terms: termsOfUse } as const;
