# AXEL SAFE TRANSPORTING: site + CRM, handoff pentru Denis

**22.10.2026 · Epic Digital Hub**

## Pe scurt

Site complet (EN / RO / ES) + CRM simplu în `/admin`, Next.js 16.4 App Router. Build-ul de producție trece (50 de pagini statice). Clientul NU are flotă proprie: organizează transport prin transportatori independenți. Nu adăugați texte care sugerează camioane proprii, tracking propriu sau certificări.

Statusul actual este **PREVIEW**: datele neconfirmate de client sunt marcate `[PLACEHOLDER]` și blochează build-ul de producție până sunt rezolvate (detalii mai jos).

## Rulare locală

```bash
pnpm install
cp .env.example .env.local      # completați: LEADS_DRIVER=local, ADMIN_PASSWORD, ADMIN_SESSION_SECRET
pnpm dev                        # http://127.0.0.1:3000 → redirect /en
pnpm typecheck && pnpm lint
pnpm build                      # rulează întâi verificarea de placeholdere
```

Notă: pe setup-ul nostru, modificările de CSS (globals.css) au cerut restart la `pnpm dev` (HMR-ul pentru CSS nu le prelua).

## Structură (detalii în README.md)

- `src/app/[locale]/…`: paginile publice (en, ro, es), root layout propriu.
- `src/app/admin/…`: CRM (root layout separat, noindex, sesiune semnată HMAC).
- `src/app/api/enquiries`: endpoint unic pentru formulare (ofertă transport + parteneriat transportator).
- `src/content/companyData.ts`: **toate datele firmei**, fiecare marcată `verified` sau `placeholder`.
- `src/content/facts.ts`: aceleași date, scrise în RO/ES.
- `src/content/copy/{en,ro,es}.ts`: textele aprobate (EN) + traducerile.
- `supabase/migrations/0001_crm.sql`: schema CRM.
- `docs/`: CRM.md, LAUNCH_CHECKLIST.md, ASSET_MANIFEST.md.

## Ce face Denis

1. **Supabase** (regiune UE): rulați `supabase/migrations/0001_crm.sql`. RLS este activ, fără politici publice; aplicația folosește doar service role key pe server.
2. **Vercel**: proiect nou din acest folder. Variabile (vezi `.env.example`):
   - `NEXT_PUBLIC_SITE_ENV=preview` (rămâne preview până la lansare)
   - `NEXT_PUBLIC_SITE_URL=https://axelsafe-transporting.com`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_PASSWORD` (puternică), `ADMIN_SESSION_SECRET` (min. 32 caractere random)
   - opțional notificări email: `RESEND_API_KEY`, `LEADS_NOTIFY_TO`, `LEADS_NOTIFY_FROM`
3. **Domeniu**: `axelsafe-transporting.com` (înregistrat la Squarespace, momentan parcare). DNS către Vercel; apex = primar, `www` → 308.
4. **Test după deploy**: o cerere de ofertă + o cerere de parteneriat pe URL-ul de producție → apar în `/admin` → marcați-le spam.

## Ce NU se lansează încă (blocat automat)

`pnpm build` cu `NEXT_PUBLIC_SITE_ENV=production` eșuează cât timp există placeholdere. Lista completă: `pnpm check:placeholders`. Pe scurt, de la client:

- program de lucru, timp de răspuns, cifra „150+ transportatori"
- linkurile reale de social media (paginile nu există încă)
- dimensiunile tipice ale semiremorcilor din exploratorul de echipamente
- procedura de verificare a transportatorilor + termenele de plată
- aprobarea FAQ-urilor (scrise de noi doar din fapte confirmate)
- paginile legale sunt **draft pentru avocat**, cu „[de confirmat]” vizibil

Confirmate deja (nu le modificați): denumire, J, CUI, sediu, CAEN, office@ + 0759 419 010, transport@ + 0728 743 509, toată Europa, prelată / frigorific / mega.

## Tracking (în cod din 23.12.2026, ticket Epic Team #46)

- **GTM + Consent Mode v2**: `src/components/consent/ConsentHead.tsx` (în `<head>` din `src/app/[locale]/layout.tsx`) setează `dataLayer` + `gtag('consent','default', …denied…)` și reaplică alegerea salvată, apoi încarcă GTM **doar dacă** `NEXT_PUBLIC_GTM_ID` (`GTM-XXXXXXX`) e setat (Vercel Production + redeploy). Fără el nu se încarcă nimic. Niciun `fbq`/`gtag` hardcodat pentru tracking.
- **Banner cookie-uri** EN/RO/ES: `src/components/consent/CookieBanner.tsx`, texte în `src/lib/consent/copy.ts`, logică în `src/lib/consent/index.ts`. Alegerea (`axel_consent`, localStorage, 6 luni, versiune `CONSENT_VERSION` – o creștem ca să re-întrebăm) → `gtag consent update` + eveniment `consent_update`. Link „Setări cookie-uri” în subsol. Adminul (`/admin`) și `/documente` au layout propriu, fără banner.
- **SPA**: `RouteTracker` împinge `virtual_page_view` la navigări (nu la prima încărcare).
- **Lead**: formularele împing `lead_submit` `{form, event_id = requestId}` după salvare, fără date personale (neschimbat).
- **Meta Pixel 1730408638432797** trăiește în container: import `docs/gtm/axelsafe-gtm-container.json`, instrucțiuni și teste în `docs/gtm/README.md` (pentru Roland). CAPI și verificarea domeniului = tichet separat.
- Politica de confidențialitate și cea de cookie-uri (EN/RO/ES) descriu Meta Pixel, Google Tag Manager, cookie-urile `_fbp`/`fr`, transferul SUA (DPF) și bannerul. Textele rămân draft pentru avocat.
- **Actualizare 24.12.2026**: containerul **GTM-M486S3SW** e publicat de Roland (v4); nu folosiți GTM-T7FBLQMS. GA4 `G-HSDY628P39` și Meta Pixel sunt în GTM, nu în cod. `docs/gtm/axelsafe-gtm-container.json` e versiunea finală (`allowDuplicatePageViews`/`autoConfig` false, evenimente GA4, Conversion Linker).
- `CONSENT_VERSION` este acum **2**; politicile și bannerul descriu și GA4 (`_ga`, `_ga_HSDY628P39`) și Google Ads (`_gcl_au`).

## Formulare în modul doar-e-mail (24.12.2026)

Cât timp nu există bază de date (`ADMIN_DEMO=1`), `/api/enquiries` trimite cererea direct pe e-mail prin Resend (cod în `src/lib/leads/notify.ts` + `src/app/api/enquiries/route.ts`). Pe Vercel Production setați `RESEND_API_KEY`, `LEADS_NOTIFY_TO=office@axelsafe-transporting.com` (opțional `LEADS_NOTIFY_FROM`) și redeploy. E-mailul NU conține link CRM și spune că cererea nu e salvată; vizitatorul vede succes doar dacă Resend a acceptat mesajul. Fără variabile rămâne 503 (formularul afișează e-mail + telefon). Când conectăm Supabase, se trece automat pe calea normală (salvare + notificare).
**Resend**: contul se creează separat pentru AXEL SAFE; domeniul `axelsafe-transporting.com` trebuie verificat în Resend (înregistrările DNS SPF și DKIM la registrar), altfel expeditorul `no-reply@axelsafe-transporting.com` e respins. Politica de confidențialitate (EN/RO/ES) îl listează acum pe Resend, Inc. (SUA, clauze contractuale standard).

## Verificare rapidă

```bash
curl -s https://axelsafe-transporting.com/ro | grep -c "<h1"            # ≥ 1
curl -s https://axelsafe-transporting.com/ro/services | grep -io 'hreflang="[a-z-]*"'
curl -s https://axelsafe-transporting.com/sitemap.xml | grep -c "<loc>"  # 27
curl -s https://axelsafe-transporting.com/robots.txt                     # preview = Disallow /
curl -s -o /dev/null -w "%{http_code}\n" https://axelsafe-transporting.com/admin   # 307 → login
```
