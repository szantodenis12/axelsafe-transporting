# GTM + Meta Pixel + Consent Mode v2 (Axel Safe Transporting)

Pixel / dataset: **1730408638432797** („Axel Safe Transporting Pixel”). Nu folosim vechiul „Philatopo Pixel”.

## Stare actuală (24.12.2026)
- Containerul **GTM-M486S3SW** este publicat de Roland (versiunea 4). **Nu folosi GTM-T7FBLQMS.** `NEXT_PUBLIC_GTM_ID` = `GTM-M486S3SW`.
- GA4 **G-HSDY628P39** și Meta Pixel **1730408638432797** trăiesc în GTM, nu în cod.
- `axelsafe-gtm-container.json` este containerul final: față de varianta inițială adaugă `allowDuplicatePageViews` / `autoConfig` false, evenimentele GA4 și Conversion Linker. Pașii de import de mai jos sunt istorici.
- `CONSENT_VERSION` = 2 (vizitatorii sunt întrebați din nou, bannerul menționează acum GA4 și Google Ads).

## Ce face site-ul (deja în cod)
- Consent Mode v2 pornește cu **tot „denied”** (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`; `functionality_storage` și `security_storage` = granted; `wait_for_update` 500 ms), înainte de GTM.
- Bannerul de cookie-uri (EN/RO/ES) apare la prima vizită. Alegerea e salvată 6 luni în `localStorage` (`axel_consent`). Linkul „Setări cookie-uri” din subsol îl redeschide.
- La fiecare alegere site-ul face `gtag('consent','update',…)` și împinge în dataLayer `{event:"consent_update", consent:{analytics, marketing}}`. Marketing ⇒ `ad_storage` + `ad_user_data` + `ad_personalization`; Analitice ⇒ `analytics_storage`.
- La navigare în site (fără reload) se împinge `{event:"virtual_page_view", page_path, page_location, page_title, language}`. Prima încărcare NU împinge acest eveniment (PageView-ul de la prima încărcare vine din triggerul Initialization).
- După trimiterea cu succes a unui formular: `{event:"lead_submit", form, event_id}` (fără date personale).
- GTM se încarcă doar dacă variabila `NEXT_PUBLIC_GTM_ID` (Vercel → Environment Variables) conține ID-ul containerului `GTM-XXXXXXX`. Fără ea, nu se încarcă nimic.

## Pași pentru Roland
1. Creează containerul Web în GTM și copiază ID-ul `GTM-XXXXXXX`.
2. **Admin → Import Container** → alege `docs/gtm/axelsafe-gtm-container.json` → *Existing* container, workspace nou → **Merge** (opțiunea „Rename conflicting…” e ok).
3. Activează **Consent Overview** (Admin → Container settings → *Enable consent overview*) și verifică că ambele tag-uri Meta apar cu „Consent: ad_storage, ad_user_data” (Needed). Dacă nu apar, deschide tag-ul → Advanced Settings → Consent Settings → *Require additional consent* și bifează `ad_storage` și `ad_user_data`.
4. Verifică în tag-urile Meta că ID-ul din cod este `1730408638432797`.
5. În **Preview** (Tag Assistant) pe site, vezi „Testare” mai jos. Apoi **Submit → Publish**.
6. Dă-i lui Denis ID-ul `GTM-XXXXXXX` ca să-l pună în `NEXT_PUBLIC_GTM_ID` (Vercel, Production) și să facă redeploy.

### Ce conține containerul
- Tag **Meta Pixel – Base + PageView** (Custom HTML): încarcă `fbevents.js`, `fbq('init')` o singură dată, `PageView` o singură dată per URL. Triggere: *Initialization – All Pages*, `virtual_page_view`, `consent_update` (ultimul acoperă cazul „a acceptat acum”, fără reload). Consent: `ad_storage` + `ad_user_data`.
- Tag **Meta Pixel – Lead**: `fbq('track','Lead',{content_name: form},{eventID: event_id})` la `lead_submit`; are ca *setup tag* tag-ul Base (pixelul e inițializat înainte de Lead). Același consent.
- Variabile Data Layer: `DLV - event_id`, `DLV - form`, `DLV - page_path`.
- Nu activa „Automatic advanced matching” pe pixel în Events Manager – nu trimitem date personale către Meta (spus și în politica de confidențialitate).

## Testare (GTM Preview + Meta Events Manager)
1. Events Manager → Dataset `1730408638432797` → **Test events** → introdu URL-ul site-ului (sau folosește codul de test), pornește GTM Preview pe același site.
2. Fereastră nouă / incognito, prima vizită: în Preview, la **Consent** trebuie să vezi toate „denied”, iar tag-urile Meta **Not fired**. În Test events **nu apare nimic**. Bannerul e vizibil.
3. Apasă **Refuz** → tot nimic în Meta; în Preview apare `consent_update`, tag-urile rămân „blocked by consent”.
4. Redeschide din „Setări cookie-uri” (subsol) → **Accept toate**: apare `consent_update`, tag-ul Base a rulat → **PageView** în Test events (un singur PageView).
5. Navighează între pagini (meniu, schimbare limbă EN/RO/ES): fiecare navigare produce `virtual_page_view` și un PageView; reload-ul produce un singur PageView.
6. Trimite un formular de test (Cerere rapidă): `lead_submit` în Preview → tag **Lead** fired → eveniment **Lead** în Test events cu `event_id` (același id e `requestId` din CRM) și `content_name` = numele formularului.
7. Retrage consimțământul (Setări → Refuz): următoarele evenimente nu mai pleacă.

## După schimbarea domeniului / go-live
- Containerul nu depinde de domeniu; dacă folosești Preview verifică pe domeniul nou.
- Confirmă că `NEXT_PUBLIC_GTM_ID` e setat pe mediul **Production** în Vercel și că ai făcut redeploy (variabilele `NEXT_PUBLIC_*` se citesc la build).
- Verifică în Events Manager că evenimentele vin de pe domeniul final și (după verificare) adaugă domeniul în *Domain verification*.

## Nu intră aici
- **Conversions API (CAPI)** și **verificarea domeniului** în Meta Business sunt tichet separat. Pentru deduplicare viitoare, `event_id` din Lead = `requestId`-ul lead-ului, deci serverul va putea trimite același `event_id`.
- GA4 este deja în container (consent `analytics_storage`; CSP-ul nu e restricționat acum).
