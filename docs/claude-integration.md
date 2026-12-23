# Integrare cu Claude (MCP)

Platforma expune un **server MCP la distanță** (`<origin>/api/mcp`, Streamable HTTP, stateless) pe care clientul îl adaugă în Claude
(claude.ai, Claude desktop, Claude mobil) ca *conector personalizat*. Claude folosește contul Claude al clientului; platforma nu apelează nicio API Anthropic.

## Configurare (client)
1. Setări → Integrări → cardul **Claude** (doar administratori) arată adresa conectorului și butonul „Conectează cu Claude”.
2. În Claude: Setări → Conectori → *Adaugă conector personalizat* → URL = `<origin>/api/mcp`, nume „AXEL SAFE”.
3. *Conectează* → login în platformă → ecranul de consimțământ (`/admin/oauth/consent`) → **Permite**.

Nu e nevoie de variabile noi: cheia de semnare se derivă (HKDF-SHA256, etichetă `mcp`) din `ADMIN_SESSION_SECRET`.
Opțional `MCP_ALLOWED_REDIRECT_URIS` (listă separată prin virgulă) pentru callback-uri suplimentare de test.

## Flux OAuth 2.1
- `GET /.well-known/oauth-protected-resource[/api/mcp]` (RFC 9728) și `/.well-known/oauth-authorization-server` (RFC 8414) — rewrites în `next.config.ts` către `src/app/api/oauth/well-known/[name]/route.ts`.
- `POST /api/oauth/register` (RFC 7591): **stateless** — `client_id` = blob semnat `{redirect_uris, name}`. Se acceptă doar `https://claude.ai/api/mcp/auth_callback`, `https://claude.com/api/mcp/auth_callback`, `http://localhost|127.0.0.1|[::1]:*` și `MCP_ALLOWED_REDIRECT_URIS` (altfel un străin ar putea înregistra propriul redirect și păcăli un admin să consimtă).
- `GET /api/oauth/authorize`: validează cererea (client, redirect_uri, PKCE S256 obligatoriu) și redirecționează la `/admin/oauth/consent` (cookie-ul de sesiune are path `/admin`; proxy-ul trimite la login și revine). Consimțământul re-validează tot și emite un cod semnat (2 min).
- `POST /api/oauth/token`: `authorization_code` (+ verificare PKCE) și `refresh_token`. Access token 1 h, refresh 30 zile (sliding la fiecare refresh). Clienți publici (`token_endpoint_auth_method=none`).
- `/api/mcp` fără token valid → `401` + `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource"`.

## Model de securitate
- Token = `base64url(JSON).base64url(HMAC)`; conține utilizator (id sau `pw` pentru parola comună), „generația”, expirarea. **Rolul și starea contului sunt citite live** din baza de date la fiecare cerere: dezactivarea unui utilizator îl taie imediat.
- Rolurile respectă `src/lib/admin/access.ts`: contabilitatea vede doar facturi, încasări, curs, alerte financiare, KPI financiar și nu are unelte de scriere.
- Scrierile folosesc aceleași structuri/numerotare ca UI-ul și respectă blocarea (`src/lib/tms/lock.ts`, `canModify`); autorul în istoric: `"<nume> (via Claude)"`.
- În modul demo (`ADMIN_DEMO=1`) uneltele de scriere răspund „mod demo — doar citire”.
- Nicio unealtă nu șterge date sau emite facturi.

## Revocare
- **Toți utilizatorii**: Setări → Integrări → „Deconectează toate sesiunile Claude” — crește „generația” (setarea `claude_integration`), toate token-urile devin invalide.
- **Un utilizator**: dezactivează-i contul în Setări → Utilizatori.
- Rotirea `ADMIN_SESSION_SECRET` invalidează și tokenurile Claude (și sesiunile admin).

## Unelte
Citire: `cauta`, `lista_comenzi`, `detalii_comanda`, `lista_facturi`, `detalii_factura`, `alerte`, `curse_active`, `flota`, `parteneri`, `rapoarte_sumar`, `curs_bnr`.
Scriere: `creeaza_task`, `adauga_nota`, `schimba_status_comanda`, `creeaza_cotatie`. Implementare: `src/lib/mcp/tools.ts`.

## Test cu MCP Inspector
`npx @modelcontextprotocol/inspector` → Transport *Streamable HTTP*, URL `http://localhost:3000/api/mcp` → *Open Auth Settings* / „Quick OAuth Flow” (redirect-ul localhost al Inspector-ului e permis). Autentifică-te în `/admin` în același browser.
Fără browser: scripturile `mcp-selftest.mjs` + `mcp-call.mjs` (în afara repo-ului, predate separat).

## Limite cunoscute
- Codurile de autorizare și refresh token-urile sunt stateless: nu se pot marca „folosite o dată” / rotate cu detecție de reutilizare (cod valabil 2 min, legat de PKCE).
- Fiecare cerere MCP face o citire a setării „generație” din baza de date.
