# AXEL SAFE — platforma de transport (admin)

Replaces Quick Cargo for AXEL SAFE TRANSPORTING (Romanian freight forwarder, subcontracts carriers; a few own vehicles).
Everything lives under `/admin` (Next.js 16, App Router, `cacheComponents: true`, React 19, Tailwind 4).
UI language: **Romanian**, using Quick Cargo's wording where it exists (the team is used to it).

## Building blocks (use these, do not reinvent)

| What | Where |
|---|---|
| Data store (generic records + events + counters + files) | `src/lib/tms/store.ts` → `const { store, user, actor } = await tms()` (checks the admin session) |
| Record contract | `src/lib/tms/types.ts` (`store.list/all/get/getMany/insert/update/remove/events/addEvent/nextNumber/uploadFile/fileUrl`) |
| Data shapes + option lists (statuses, currencies, VAT codes, units…) | `src/lib/tms/kinds.ts` |
| Status labels + badge tones | `src/lib/tms/status.ts` (`statusOf(kind, status)`) |
| Settings (company, nomenclatures, document series, numbering) | `src/lib/tms/settings.ts` (`getCompany`, `getNomenclatures`, `seriesFor`, `defaultSeries`, `nextDocNumber`, `peekDocNumber`, `getSetting`, `saveSetting`) |
| BNR exchange rates | `src/lib/tms/fx.ts` (`bnrRate`, `bnrHistory`, `convert`) |
| Alerts (computed) | `src/lib/tms/alerts.ts` (`computeAlerts(store)`) |
| Formatting | `src/lib/tms/format.ts` (`fmtMoney`, `fmtDate`, `fmtDateTime`, `fmtAgo`, `daysUntil`, `sumByCurrency`) |
| FormData parsing + action result | `src/lib/tms/forms.ts` (`str/req/num/int/bool/all/rows/clean/guard`, `ActionState`) |
| Server UI kit | `src/components/admin/kit/index.tsx` (`PageHeader, Panel, Kpi, Badge, StatusBadge, Money, DataTable, DescList, EmptyState, Notice, Tabs, qs, Pagination, FilterBar, FilterSelect, Field, FormSection, SelectOptions, EventLog, StatRow, BarList`) |
| Client UI kit | `src/components/admin/kit/client.tsx` (`ActionForm, SubmitButton, FieldError, ActionButton, AutoSubmitSelect, useRepeater, AddRowButton, RemoveRowButton, PrintButton, CopyText, Toast`) |
| CSS classes | `src/app/admin/admin.css`: `a-panel a-btn a-btn-primary a-btn-sm a-btn-ghost a-btn-danger a-btn-icon a-input a-select a-textarea a-input-sm a-check a-table a-badge a-icon a-tabs a-tab a-dl a-label a-title a-h2 a-num a-chip a-pop a-doc` |
| **Reference module** (copy its patterns) | `src/app/admin/(crm)/locatii/*` — list page, form, actions, detail + history |

### Theme
Two themes (`<html data-theme="dark|light">`). Never hard-code colours: use Tailwind tokens (`text-ink`, `text-ink-2`, `text-ink-3`,
`bg-surface`, `border-line`, `border-line-strong`) and CSS variables (`var(--a-panel)`, `var(--tone-green-bg)` …).
Tones: blue | green | amber | red | violet | teal | grey. Check both themes mentally: no white-on-white, no navy-on-navy.

### Conventions
- Pages: `src/app/admin/(crm)/<route>/page.tsx`, async server components. `params` and `searchParams` are **Promises**.
  The layout already wraps pages in `<Suspense>`; call `await tms()` first (it redirects when signed out).
- Mutations: `"use server"` actions in a sibling `actions.ts`, signature `(prev: ActionState, fd: FormData) => Promise<ActionState>`,
  body wrapped in `guard(async () => { … })`, then `revalidatePath(...)`. Return `{ ok: true, message }` or `{ ok: true, redirectTo }`,
  validation problems as `{ error, fieldErrors }`.
- Forms: server component renders `<ActionForm action={…}>` with plain inputs (`className="a-input"` etc.) and `FormSection`/`Field`.
  Interactive parts (repeatable rows, live totals, pickers that fill other fields) go in small `"use client"` components next to the page.
  Repeatable rows use indexed names (`stops.0.city`) and are read with `rows(fd, "stops")`.
- Numbers typed by humans may be "1.234,56": always parse with `num()` / `parseNumber()`.
- Dates: `<input type="date">` → "YYYY-MM-DD". Store dates as that string; datetimes as ISO.
- Money: keep the currency next to every amount; never add different currencies together (use `sumByCurrency`).
- Every record write goes through `store.insert/update` (it writes the history log automatically). Use `store.addEvent` for notes.
- Soft delete = `store.update(id, { archived: true }, actor)`; hard delete only for drafts.
- Numbers of documents: `nextDocNumber(store, "order" | "invoice" | …, series)` at save time (never at form render).
- Files: `store.uploadFile(recordId, { name, type, bytes })` → path; link with `/admin/fisiere?path=${encodeURIComponent(path)}`.
  Max 20 MB; accept pdf/jpg/png/webp/heic/xml.
- Print documents (comandă, confirmare, factură, CMR): a page that renders `<div className="a-doc">…</div>` (A4, white, print CSS ready)
  plus `<PrintButton/>` in a `no-print` toolbar. Pull company data from `getCompany(store)`.
- Lists: `PageHeader` + `Panel flush` + `FilterBar` + `DataTable` + `Pagination` (50 per page), empty states with a call to action.
- Detail pages: `PageHeader` with actions, `Tabs` (via `?tab=`) when the record has several areas, right column with `EventLog`.
- Copy: short, plain Romanian, „tu" form. Labels follow Quick Cargo (see the inventory). No jargon in English.
- Mobile: everything must work at 390 px (tables scroll horizontally inside the panel; forms collapse to one column).
- Accessibility: every input has a label; buttons have text or `aria-label`.

### Do not
- Do not edit shared files (`src/lib/tms/*`, `src/components/admin/kit/*`, `src/components/admin/shell/*`, `src/app/admin/admin.css`,
  `src/app/admin/layout.tsx`, `src/app/admin/(crm)/layout.tsx`). If you need something there, write it locally in your module
  and mention it in your report.
- Do not start dev servers or browsers. Type-check with `npx tsc --noEmit` and fix only errors in your own files.
- Do not commit. Do not touch `.env*`, `supabase/`, or the public website.

## Rute / routing
`/admin/rute` (kind `route`), `src/lib/tms/routing.ts` (server-only), `src/components/admin/map/TmsMap.tsx` (Leaflet). Provider priority, from env vars:
1. `VALHALLA_URL` — self-hosted Valhalla (open source, no key), costing `truck` → provider `valhalla`.
2. `ORS_API_KEY` and/or `ORS_BASE_URL` — OpenRouteService `driving-hgv` → provider `ors`. `ORS_BASE_URL` defaults to `https://api.heigit.org/openrouteservice`;
   with a self-hosted ORS the key is optional (Authorization header only when `ORS_API_KEY` is set).
3. Nothing set — public OSRM demo (car profile, `approximate: true`) → provider `osrm-demo`. Not for production load.
`HERE_API_KEY` is reserved, not implemented. Keys never reach the client: routes are computed in server actions (`rute/actions.ts`).
Orders: `routeId`, `route.km`; dashboard map + "Azi pe camion" in `(crm)/_dashboard/`; `OrderData.lastPosition` is filled in phase 2 (driver phone).

## Poziția camionului și alerte de cursă (faza 2)

- Șoferul trimite poziția de pe `/documente/<orderId>/<token>` (buton + trimitere automată la 10 min). Acțiunea `sendTruckPosition` (rate limit 1/2 min/comandă/IP) scrie `data.lastPosition` și `data.positions` (ultimele 300). Cheile `lastPosition`/`positions` sunt excluse din istoric și din căutare (`search.ts`); în istoric apare doar prima poziție a zilei.
- `next.config.ts`: `Permissions-Policy` global are `geolocation=()`; regula `/documente/:path*` vine după și îl suprascrie cu `geolocation=(self)` (Next: ultima regulă câștigă per cheie).
- Alerte „Curse” (`alerts.ts`, constante în capul fișierului): sosire întârziată / risc de întârziere, oprire lungă, fără poziție, abatere de la rută. Helperii ETA sunt în `trip.ts`.

## Planificator pe camion și task-uri automate din alerte

- **Planificator › Camioane în timp** (`(crm)/planificator/Timeline.tsx`, logica pură în `src/lib/tms/planner.ts`): rânduri = vehicule proprii active, coloane = zile (7/14, `?from=YYYY-MM-DD&days=7`). Bara unei comenzi = prima încărcare → ultima descărcare, colorată după status. Golurile ≥ 4 h apar ca „Liber · durată”; pentru fiecare gol care urmează unei descărcări se propun „Retururi”: cotații disponibile/ofertate și comenzi `pending` fără camion/transportator, cu încărcarea în interval, ordonate după km (linie dreaptă × 1,25) între locul descărcării și locul încărcării (fallback: același oraș / aceeași țară).
- **Task-uri automate** (`src/lib/tms/alert-tasks.ts`): alertele importante (toate cele depășite, cursele cu „Risc”/„Oprit”, facturile scadente azi) creează task-uri cu `source: "alert"`, `alertKey` stabil (`Alert.key` din `alerts.ts`) și `alertHref`. Dedupe: nu se creează al doilea task deschis pentru aceeași cheie; după ce task-ul e finalizat/arhivat se recreează doar dacă alerta e încă activă și au trecut 7 zile. Responsabil = `forwarderName` al comenzii (doar alerte de cursă), altfel nealocat. Rulează din cron (`/api/cron/alert-tasks`, `CRON_SECRET`, zilnic 05:00 UTC în `vercel.json`) și oportunist la deschiderea paginilor Alerte / Task-uri (max o dată la 10 min, marcaj în setarea `alert_tasks_sync`). Comutator: Setări › Stare sistem › „Creează task-uri automat din alerte” (setarea `alert_tasks`, implicit pornit). În modul demo (store read-only) nu se scrie nimic: pagina de task-uri afișează task-urile care s-ar crea, ca elemente virtuale „Automat”.
## GPS: progres, ETA și status automat

**Progres și ETA** (`src/lib/tms/progress.ts`, pur/izomorf; `computeProgress`)
- Poziția (`lastPosition`) se proiectează pe cel mai apropiat segment al rutei salvate (`routeId` → `geometry`). `km parcurși` = lungimea traseului până la proiecție, `km rămași` = total − parcurși (până la ultima descărcare), `% = parcurși / total` (0–100). `offKm` = distanța de la poziție la traseu (alerta „Abatere”: > 30 km pe rută salvată, > 60 km pe linia dintre opriri).
- Fără rută salvată: același calcul pe linii drepte prin opririle cu GPS × 1,25, marcat „estimativ”.
- ETA = `max(acum, ora poziției + durata)`, unde durata = condus (`km rămași / viteză`) + pauze UE (`driveDurationMs`): 45 min după fiecare 4,5 h de condus, 11 h odihnă zilnică după fiecare 9 h de condus (șoferul se presupune odihnit la poziția curentă; orele deja consumate nu se cunosc). Viteza = media rutei salvate (profil camion, limitată la 55–85 km/h), altfel 70 km/h.
- Rafinare live (`trip-live.ts`, doar server): dacă există Valhalla/ORS, pagina comenzii calculează cu `computeRoute` (profil camion) timpul de la poziție prin opririle rămase și salvează `data.eta = { at, etaIso, remainingKm, source }` (cache 15 min, nu intră în istoric/căutare). Așteptarea maximă ~3 s; la timeout se folosește formula, iar răspunsul tardiv se salvează pentru randarea următoare. Nu rulează în demo și nici pentru dashboard/listă (acestea folosesc doar cache-ul existent).
- Față de fereastra de descărcare (data + ora ultimei descărcări): marjă = planificat − ETA; `< 0` → „Întârziere”, `< 1 h` → „Risc”, altfel „La timp”. Alertele de curse (`alerts.ts`) folosesc aceleași numere (badge „Risc” pentru ambele cazuri previzionate; „Întârziat” rămâne pentru ora planificată depășită).
- UI: panoul „Cursă” în pagina comenzii (`comenzi/[id]/TripPanel.tsx`), popup-ul camionului pe harta din dashboard, coloana „Parcurs / ETA” în „Azi pe camion”, bară de % în coloana Status din lista de comenzi.

**Status automat din poziție** (`geofence.ts` pur + `auto-status.ts` server)
- Setare: Setări › Stare sistem › „Status automat din GPS” (`gps_auto_status`: `enabled` implicit pornit, `radiusKm` implicit 2). Opririle fără coordonate GPS sunt ignorate; o poziție cu acuratețe mai slabă decât raza e ignorată pentru geofence.
- Reguli: (1) intrare în raza unei încărcări: `pending → in_progress`; (2) ieșire din raza ULTIMEI încărcări după ce a fost înăuntru: `→ loaded` + încărcările primesc `doneAt` (fallback fără intrare văzută: ora încărcării + 2 h trecută, camionul la ≥ 25 km de încărcare și cu ≥ 25 km mai aproape de descărcare decât încărcarea); (3) în raza ULTIMEI descărcări: `loaded → unloaded` după ieșire cu ≥ 15 min înăuntru sau la 30 min înăuntru; descărcările primesc `doneAt`. Niciodată înapoi, niciodată dincolo de `unloaded` (documente / finalizare rămân manuale), comenzile anulate / finalizate / blocate (`lock.ts`) nu se ating.
- Fiecare schimbare scrie evenimentul „Status schimbat automat (GPS): X → Y”, actor „Sistem (GPS)”. Starea geofence e în `data.geo` (prima intrare / ieșire pe index de oprire), `trip.arrivedLoadingAt/arrivedUnloadingAt` se completează automat.
- Demo (store read-only): nu se scrie nimic; pagina comenzii arată „Status sugerat de GPS: …” (`suggestStatusFromGps` reia istoricul de poziții prin aceleași reguli). Același mesaj apare și în producție când comutatorul e oprit.
- **Furnizor GPS (Webfleet, rFMS, …)**: un webhook / job periodic mapează vehiculul la comanda activă (după `vehicle.plate`) și apelează, pentru fiecare ping: `applyPositionToOrder(store, orderRecord, { lat, lon, at, accuracy, source: "provider" })` din `src/lib/tms/auto-status.ts`. Funcția salvează poziția (`lastPosition` doar dacă e cea mai nouă, `positions` ≤ 300), rulează regulile și scrie statusul. Șoferul din linkul QR (`sendTruckPosition`) folosește exact aceeași funcție (`source: "driver"`).

- Task-urile create din e-mail vor veni mai târziu (necesită acces la căsuța de e-mail).
