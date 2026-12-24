/**
 * Consent Mode v2 — shared constants, storage and dataLayer helpers (browser side).
 *
 * Nothing here loads a tracker. The site only (1) sets the Consent Mode defaults, (2) loads the GTM container when
 * NEXT_PUBLIC_GTM_ID is set and (3) tells GTM what the visitor chose. Meta Pixel / GA4 live INSIDE the container
 * (docs/gtm/README.md) and only fire when the matching consent signal is "granted".
 */

export const CONSENT_KEY = "axel_consent";
/** Bump to re-ask everybody (new cookie category, new vendor, new purpose). The inline bootstrap reads the same value. */
export const CONSENT_VERSION = 2;
/** A choice is kept for 6 months, then the banner asks again. */
export const CONSENT_MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;
export const CONSENT_CHANGE_EVENT = "axel:consent-change";
export const OPEN_SETTINGS_EVENT = "axel:open-cookie-settings";

export type ConsentChoice = { analytics: boolean; marketing: boolean };
type Stored = { v: number; a: 0 | 1; m: 0 | 1; t: number };

type Layer = Record<string, unknown> | IArguments;
const w = () => window as unknown as { dataLayer?: Layer[]; gtag?: (...a: unknown[]) => void };

/** Raw localStorage value if it is a valid, current, non-expired choice; otherwise "". Stable string → usable as a store snapshot. */
export function readRawConsent(): string {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return "";
    const s = JSON.parse(raw) as Stored;
    if (s.v !== CONSENT_VERSION || typeof s.t !== "number" || Date.now() - s.t > CONSENT_MAX_AGE_MS) return "";
    return raw;
  } catch {
    return "";
  }
}

export function parseConsent(raw: string): ConsentChoice | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Stored;
    return { analytics: s.a === 1, marketing: s.m === 1 };
  } catch {
    return null;
  }
}

export function subscribeConsent(cb: () => void) {
  window.addEventListener(CONSENT_CHANGE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function consentSignals(c: ConsentChoice) {
  const marketing = c.marketing ? "granted" : "denied";
  return {
    ad_storage: marketing,
    ad_user_data: marketing,
    ad_personalization: marketing,
    analytics_storage: c.analytics ? "granted" : "denied",
  } as const;
}

/** Saves the choice, updates Consent Mode and tells the container (event `consent_update`, used as trigger for the Meta Pixel tags). */
export function saveConsent(c: ConsentChoice) {
  const stored: Stored = { v: CONSENT_VERSION, a: c.analytics ? 1 : 0, m: c.marketing ? 1 : 0, t: Date.now() };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(stored));
  } catch {
    /* storage blocked: the choice applies to this page view and the banner asks again next time (safe direction) */
  }
  const win = w();
  win.dataLayer = win.dataLayer || [];
  // gtag() (defined by the inline bootstrap) pushes its `arguments` object, which is what GTM expects for consent commands.
  win.gtag?.("consent", "update", consentSignals(c));
  win.dataLayer.push({ event: "consent_update", consent: { analytics: c.analytics, marketing: c.marketing } });
  window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));
}

/** SPA navigation: `virtual_page_view` for the container's PageView tag. Not sent for the first load (the container handles that one). */
export function pushVirtualPageView(language: string) {
  const win = w();
  win.dataLayer = win.dataLayer || [];
  win.dataLayer.push({
    event: "virtual_page_view",
    page_path: window.location.pathname + window.location.search,
    page_location: window.location.href,
    page_title: document.title,
    language,
  });
}

/** Inline <head> script: dataLayer + Consent Mode defaults (all denied) + re-apply a stored choice synchronously, BEFORE the GTM snippet. */
export const CONSENT_BOOTSTRAP = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted',wait_for_update:500});
gtag('set','ads_data_redaction',true);gtag('set','url_passthrough',false);
try{var s=JSON.parse(localStorage.getItem('${CONSENT_KEY}')||'null');
if(s&&s.v===${CONSENT_VERSION}&&typeof s.t==='number'&&Date.now()-s.t<=${CONSENT_MAX_AGE_MS}){
gtag('consent','update',{ad_storage:s.m?'granted':'denied',ad_user_data:s.m?'granted':'denied',ad_personalization:s.m?'granted':'denied',analytics_storage:s.a?'granted':'denied'});}
}catch(e){}`;

export const GTM_ID = /^GTM-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GTM_ID?.trim() ?? "") ? process.env.NEXT_PUBLIC_GTM_ID!.trim() : "";

export const gtmLoader = (id: string) =>
  `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${id}');`;
