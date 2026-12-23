import { CONSENT_BOOTSTRAP, GTM_ID, gtmLoader } from "@/lib/consent";

/**
 * Goes inside <head> of the [locale] root layout (NOT admin / documente, which have their own layouts).
 * Order matters: Consent Mode defaults first, then the GTM loader. Without NEXT_PUBLIC_GTM_ID only the (harmless) bootstrap is emitted.
 */
export function ConsentHead() {
  return (
    <>
      <script id="consent-bootstrap" dangerouslySetInnerHTML={{ __html: CONSENT_BOOTSTRAP }} />
      {GTM_ID && <script id="gtm-loader" dangerouslySetInnerHTML={{ __html: gtmLoader(GTM_ID) }} />}
    </>
  );
}

/** First child of <body>: GTM's <noscript> fallback. Consent stays "denied" by default, so it cannot fire marketing tags. */
export function GtmNoscript() {
  if (!GTM_ID) return null;
  return (
    <noscript>
      <iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" />
    </noscript>
  );
}
