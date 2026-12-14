# ANAF e-Factura: integration facts

Verified on 14.12.2026 from the official documents:
- **ANAF OAuth procedure:** `static.anaf.ro/static/10/Anaf/Informatii_R/API/Oauth_procedura_inregistrare_aplicatii_portal_ANAF.pdf`.
- **e-Factura API presentation:** `mfinante.gov.ro/static/10/eFactura/prezentare api efactura.pdf`.
- **The public validator,** probed live.

## OAuth2 (ANAF IdP)

- **Registration** is done by the developer, once, at anaf.ro › Servicii Online › Înregistrare utilizatori › DEZVOLTATORI APLICAȚII › „Înregistrare pentru API-uri”. You get an account, then go to „Editare profil Oauth” › Gestionare aplicații:
  1. Enter the application name.
  2. Pick the service E-Factura (and E-Transport if wanted).
  3. Enter the Callback URL.
  4. Click „Generare Client ID”, which gives you the Client ID and Client Secret.
- **Users (the companies) do not register.** They authorize the app by logging in with their **qualified digital certificate**. Tokens are bound to the certificate's serial number and that user's SPV rights. The certificate holder must have SPV rights for the company's CUI.
- **Authorize:** `https://logincert.anaf.ro/anaf-oauth2/v1/authorize`. Send `response_type=code`, `client_id`, `redirect_uri` (= the registered Callback URL), `token_content_type=jwt` and `state`.
- **Token:** `https://logincert.anaf.ro/anaf-oauth2/v1/token`. POST, with HTTP Basic auth `client_id:client_secret` and a form body. Send `token_content_type=jwt` on BOTH the authorize query and the token request body.
  - **Code exchange:** `grant_type=authorization_code&code=…&redirect_uri=…&token_content_type=jwt`.
  - **Refresh:** `grant_type=refresh_token&refresh_token=…&token_content_type=jwt`. The response contains NEW `access_token` and `refresh_token`, and both must be saved (treat it as rotation).
- **Lifetimes:** the **access token is valid 90 days** and the **refresh token 365 days**. Using the refresh token gives a new access token. After the refresh token expires, the user must authorize again with the certificate. The JWT `exp` claim holds the expiry.
- Tokens are secrets. The app must store them securely, and if they leak they must be reported to ANAF.

## e-Factura REST (OAuth variant: base `https://api.anaf.ro/{test|prod}/FCTEL/rest`, header `Authorization: Bearer <access_token>`)

- **Upload:** `POST /upload?standard=UBL&cif=<numeric CUI>` with optional `&extern=DA` (buyer outside RO, no CUI/NIF), `&autofactura=DA` and `&executare=DA`. The body is the XML with `Content-Type: text/plain`.
  - `standard` takes UBL | CN (credit note) | CII | RASP.
  - The `cif` receives error messages when the seller can't be read from the XML, and must have SPV rights.
  - `/uploadb2c` exists for B2C.
  - The response is XML carrying `index_incarcare` and `ExecutionStatus` (0 = accepted for processing, 1 = errors in `<Errors errorMessage="…">`). Parse it leniently.
- **Status:** `GET /stareMesaj?id_incarcare=<index>`. It returns `stare` = `ok` | `nok` | `in prelucrare` | `XML cu erori nepreluat de sistem`, plus `id_descarcare` when ok/nok.
  - `ok`: validated, delivered to the buyer; the download holds the original + the MF signature.
  - `nok`: errors, NOT delivered; the download holds the errors + the signature.
- **List messages:** `GET /listaMesajeFactura?zile=<1..60>&cif=<CUI>[&filtru=E|T|P|R]`.
  - Filters: E = errors, T = sent, P = received, R = buyer messages.
  - Each item has `data_creare`, `cif`, `id_solicitare` (upload index), `detalii`, `cif_emitent`, `cif_beneficiar`, `tip` (FACTURA TRIMISA / FACTURA PRIMITA / ERORI FACTURA / MESAJ CUMPARATOR …) and `id` (for download).
  - Paged variant: `/listaMesajePaginatieFactura?startTime=<ms>&endTime=<ms>&cif=<CUI>&pagina=<n>[&filtru=…]`.
- **Download:** `GET /descarcare?id=<id>`. It returns a ZIP with 2 XMLs: the invoice (or the errors) and the MF signature.
- **Validate (no auth):** `POST https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/{FACT1|FCN}` with `Content-Type: text/plain` and the XML as the body. The response is JSON `{ "stare": "ok" | "nok", "Messages": [{ "message": "…" }], "trace_id": "…" }`. Use FACT1 for invoices and FCN for credit notes.
- **XML → PDF (no auth):** `POST https://webservicesp.anaf.ro/prod/FCTEL/rest/transformare/{FACT1|FCN}[/DA]`. Adding `/DA` skips validation.
- **Signature check (no auth):** `POST https://webservicesp.anaf.ro/api/validate/signature`, multipart with `file` + `signature`.
- **Test vs prod:** the test environment is the same paths under `/test/`. With the OAuth variant, the same token works for both.

## Product decisions for AXEL SAFE

- **Env:** `ANAF_CLIENT_ID`, `ANAF_CLIENT_SECRET`, `ANAF_ENV` (`test` by default, `prod` when live), `ANAF_REDIRECT_URI` (defaults to `${siteUrl}/admin/e-factura/callback`) and `CRON_SECRET`.
- **The Callback URL registered at ANAF must match the deployed domain exactly.** When the platform moves to the client's domain, the app at ANAF must be updated or re-registered and the company must connect again (Epic Team ticket #42).
- **Legal deadline:** B2B invoices with a Romanian buyer go to SPV within the legal term (5 working days from issue, per the rules we know; have the accountant confirm it). The platform warns before it.
