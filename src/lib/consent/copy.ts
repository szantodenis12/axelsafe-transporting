import type { Locale } from "@/lib/i18n";

export type ConsentCopy = {
  region: string;
  title: string;
  text: string;
  policy: string;
  acceptAll: string;
  rejectAll: string;
  settings: string;
  save: string;
  back: string;
  settingsTitle: string;
  settingsText: string;
  footerLink: string;
  categories: { necessary: [string, string]; analytics: [string, string]; marketing: [string, string] };
  alwaysOn: string;
};

export const consentCopy: Record<Locale, ConsentCopy> = {
  en: {
    region: "Cookie consent",
    title: "Cookies on this website",
    text: "We always use what is strictly necessary for the site to work. With your consent we also use analytics and marketing cookies (Meta Pixel) to measure how well our ads work. You can accept, refuse or choose, and change your mind at any time.",
    policy: "Cookie Policy",
    acceptAll: "Accept all",
    rejectAll: "Refuse",
    settings: "Settings",
    save: "Save choices",
    back: "Back",
    settingsTitle: "Cookie settings",
    settingsText: "Choose which categories you allow. Nothing optional is switched on before you decide.",
    footerLink: "Cookie settings",
    alwaysOn: "Always on",
    categories: {
      necessary: ["Necessary", "Needed for the site to work and to remember this choice. They cannot be switched off."],
      analytics: ["Analytics", "Help us understand how the site is used. No analytics tool is active at the moment."],
      marketing: ["Marketing", "Meta Pixel (Meta Platforms Ireland): measures the effect of our ads and the requests that come from them."],
    },
  },
  ro: {
    region: "Consimțământ cookie-uri",
    title: "Cookie-uri pe acest site",
    text: "Folosim întotdeauna ce este strict necesar pentru funcționarea site-ului. Cu acordul tău folosim și cookie-uri de analiză și de marketing (Meta Pixel) ca să măsurăm cât de bine funcționează reclamele noastre. Poți accepta, refuza sau alege, și te poți răzgândi oricând.",
    policy: "Politica de cookie-uri",
    acceptAll: "Accept toate",
    rejectAll: "Refuz",
    settings: "Setări",
    save: "Salvează alegerea",
    back: "Înapoi",
    settingsTitle: "Setări cookie-uri",
    settingsText: "Alege categoriile pe care le permiți. Nimic opțional nu pornește înainte să decizi.",
    footerLink: "Setări cookie-uri",
    alwaysOn: "Mereu active",
    categories: {
      necessary: ["Necesare", "Sunt necesare pentru funcționarea site-ului și pentru a ține minte această alegere. Nu pot fi dezactivate."],
      analytics: ["Analitice", "Ne ajută să înțelegem cum este folosit site-ul. Momentan nu este activ niciun instrument de analiză."],
      marketing: ["Marketing", "Meta Pixel (Meta Platforms Ireland): măsoară efectul reclamelor noastre și cererile care vin din ele."],
    },
  },
  es: {
    region: "Consentimiento de cookies",
    title: "Cookies en este sitio web",
    text: "Usamos siempre lo estrictamente necesario para que la web funcione. Con tu consentimiento usamos también cookies de analítica y de marketing (Meta Pixel) para medir la eficacia de nuestros anuncios. Puedes aceptar, rechazar o elegir, y cambiar de opinión cuando quieras.",
    policy: "Política de cookies",
    acceptAll: "Aceptar todas",
    rejectAll: "Rechazar",
    settings: "Configuración",
    save: "Guardar selección",
    back: "Atrás",
    settingsTitle: "Configuración de cookies",
    settingsText: "Elige qué categorías permites. Nada opcional se activa antes de que decidas.",
    footerLink: "Configuración de cookies",
    alwaysOn: "Siempre activas",
    categories: {
      necessary: ["Necesarias", "Imprescindibles para que la web funcione y para recordar esta elección. No se pueden desactivar."],
      analytics: ["Analíticas", "Nos ayudan a entender cómo se usa la web. Ahora mismo no hay ninguna herramienta de analítica activa."],
      marketing: ["Marketing", "Meta Pixel (Meta Platforms Ireland): mide el efecto de nuestros anuncios y las solicitudes que provienen de ellos."],
    },
  },
};
