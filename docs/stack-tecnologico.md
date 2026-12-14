# SnapRooms — Stack tecnologico

Panoramica delle tecnologie usate da SnapRooms e del loro ruolo. Aggiornato al 7 dicembre 2026, dopo il passaggio a Next.js 16 e la pulizia delle dipendenze.

SnapRooms è una web app per raccogliere foto e video degli ospiti di un evento. Gli ospiti entrano con un link o un QR code, senza app e senza registrazione. L'organizzatore gestisce eventi, piani a pagamento e download dalla dashboard.

---

## 1. Architettura in breve

```
Browser (ospite / organizzatore / admin)
   │
   ▼
Vercel (hosting, funzioni in fra1 Francoforte)
   ├─ proxy.js (middleware Node.js) → lingua, redirect, CSP con nonce
   ├─ Next.js 16 App Router → pagine (SSR) + API route
   ├─ Vercel Cron → job pianificati (pulizie, promemoria, scadenze)
   │
   ├──► Neon Postgres (via Prisma) ........ dati: eventi, foto, owner, pagamenti
   ├──► Vercel Blob ........................ file: foto originali, copertine, consegne private
   ├──► Mux ................................ video: upload diretto, transcodifica, streaming
   ├──► Stripe ............................. pagamenti e abbonamenti
   ├──► Resend ............................. email transazionali
   ├──► Upstash Redis ...................... rate limiting
   ├──► Cloudflare Turnstile ............... anti-bot sulla creazione degli eventi
   ├──► PostHog ............................ analytics di prodotto
   └──► Sentry ............................. monitoraggio errori
```

---

## 2. Runtime e framework

| Tecnologia | Versione | A cosa serve |
|---|---|---|
| **Node.js** | 24.x (`engines`) | Runtime di build, API route, middleware e cron. |
| **Next.js** (App Router) | 16.5 | Framework full-stack: pagine React con rendering lato server, API route (`app/api/**`), metadata SEO, sitemap, immagini OG. |
| **Turbopack** | incluso in Next 16 | Bundler di default per sviluppo e produzione. `npm run dev:webpack` resta disponibile come alternativa in locale. |
| **React** | 19.3 | Interfaccia utente (room, dashboard, pricing, landing). |
| **`proxy.js`** | Next 16 (ex `middleware.js`) | Gira su **Node.js** a ogni richiesta di pagina HTML. Rileva la lingua e fa i redirect (`/pricing` → `/it/pricing`), genera il **nonce CSP** per ogni richiesta e imposta gli header di sicurezza. Non gira su `/api` né sui file statici. |
| **JavaScript** (+ TypeScript per i tipi) | TS 5.5 | La maggior parte del codice è `.js`/`.jsx`. TypeScript serve per `tsconfig` e per pochi file `.tsx` (es. `global-error.tsx`). |

---

## 3. Interfaccia (frontend)

| Tecnologia | A cosa serve |
|---|---|
| **Tailwind CSS 3** + `tailwindcss-animate`, `tailwind-merge`, `clsx`, `class-variance-authority` | Stili, varianti dei componenti, animazioni. |
| **shadcn/ui** (`components.json`) su **Radix UI** | Componenti accessibili: dialog, alert-dialog, dropdown, popover, tabs, accordion, collapsible, tooltip, select, switch, sheet (`components/ui/`, solo quelli effettivamente usati). |
| **lucide-react** | Icone. |
| **next/font** (Google Fonts) | Font scaricati in build e serviti da Vercel, senza richieste a Google dal browser. |
| **zod** | Validazione dei dati (lato server; vedi §4). |
| **qrcode.react** | QR code dell'evento (modale QR e pagina di stampa `/event/[slug]/print`). |
| **react-easy-crop** | Ritaglio della foto di copertina. |
| **recharts** | Grafici della dashboard analytics e admin. |
| **date-fns** | Date: scadenze, conservazione, formattazione. |

**Demo come ospite** (`/[locale]/demo`, `components/demo/guest-demo-page.jsx`): la room vista da un invitato, con foto di esempio e una coda di caricamento simulata (`lib/demo-upload-sim.js`). I file scelti dal visitatore restano nel browser come object URL: nessuna chiamata API, niente Blob, niente database. Pagina `noindex`, fuori dalla sitemap; eventi PostHog `demo_*` solo con consenso. Nasce dal benchmark competitivo di dicembre 2026 (roadmap P0: «prova prima di chiedere l'email»).

---

## 4. Backend e API

| Tecnologia | A cosa serve |
|---|---|
| **Next.js API Route** (`app/api/**`) | Tutte le API: eventi, upload, download, owner, Stripe, webhook, cron, admin. Ogni percorso ha il proprio file di route; la logica sta in moduli dedicati (`lib/server/admin-routes.js`, `owner-routes.js`, `photographer-upload-routes.js`, `event-routes.js`, `stripe-webhook/*`). Il catch-all `app/api/[[...path]]/route.js` è rimasto solo per `GET /api` e per la risposta 404 JSON dei percorsi sconosciuti. |
| **zod** | Validazione dei payload in ingresso (`lib/server/schemas.js`). |
| **Autenticazione owner** (fatta in casa, `lib/server/owner-auth.js`) | Sessione in un cookie firmato con **HMAC-SHA256**, protezione CSRF sulle operazioni di scrittura, scadenza per inattività. |
| **Autenticazione admin** (`lib/server/admin-credential-store.js`) | Password con hash **scrypt** e confronto a tempo costante. |
| **Allowlist dei redirect** (`lib/safe-redirect.js`) | Dopo il login accetta solo destinazioni interne approvate (protezione da open redirect). |

---

## 5. Dati

| Tecnologia | A cosa serve |
|---|---|
| **PostgreSQL su Neon** | Database principale: eventi, foto e video (metadati), owner, abbonamenti, momenti, like, consegne private, job, visualizzazioni. Branch separati per produzione e sviluppo. |
| **Prisma 6** (`prisma/schema.prisma`) | ORM e migrazioni. Le migrazioni passano **solo** da `npm run db:migrate:preview` / `db:migrate:production` (script con controlli in `scripts/run-migration-safe.sh`). Le scorciatoie dirette sono bloccate di proposito. |
| **Lock advisory Postgres** | Rendono atomiche le quote: per esempio la quota di 500 video per evento (`reserveVideoSlot`). |

---

## 6. File e media

| Tecnologia | A cosa serve |
|---|---|
| **Vercel Blob** | Foto originali degli ospiti, copertine degli eventi, file della Private Delivery. Upload in più parti con ripresa automatica. |
| **sharp** 0.35 | Elaborazione immagini lato server: versioni ridotte per la galleria, watermark SnapRooms sui download Free, rimozione dei metadati privati (GPS/EXIF). |
| **Mux** | Video degli ospiti: il browser carica il file direttamente su Mux, poi Mux transcodifica (max 1080p) e fornisce poster, HLS e MP4. Gli stati del video arrivano via webhook (`/api/webhooks/mux`). Ambienti separati per produzione e anteprima. |
| **archiver** | Crea in streaming lo ZIP della galleria (`/api/download/gallery`), diviso in parti da 200 foto. |

**Limiti di prodotto** (fonte unica: `lib/video-limits.js` e `lib/server/entitlements.js`):

- foto Free: 50 per evento, 30 finché l'email non è verificata;
- video: 60 s e 150 MB ciascuno, 500 per evento, solo sui piani a pagamento.

---

## 7. Pagamenti

| Tecnologia | A cosa serve |
|---|---|
| **Stripe** (SDK `stripe` 22) | Checkout per Pro Event, Wedding Pro, sblocco originali ed evento extra; abbonamenti Professional mensili e annuali; Customer Portal. I webhook (`/api/stripe/webhook`) sono verificati con firma. Prezzi in EUR, con `currency_options` in USD fuori dall'area euro. |

---

## 8. Email

| Tecnologia | A cosa serve |
|---|---|
| **Resend** | Email transazionali: verifica email, link di gestione dell'evento, digest delle nuove foto, promemoria di scadenza (T-30, T-7, T0), email di fatturazione e alert operativi. |

---

## 9. Sicurezza e antiabuso

| Tecnologia | A cosa serve |
|---|---|
| **Upstash Redis** + rate limiter interno (`lib/server/rate-limiter.js`) | Limitazione delle richieste per IP o owner su upload, creazione eventi, download, login e API pubbliche. |
| **Cloudflare Turnstile** | Captcha invisibile sulla creazione pubblica degli eventi. Se Cloudflare non risponde, la richiesta passa comunque (fail-open) e viene registrato l'evento `security_check_degraded`. |
| **CSP con nonce per richiesta** (`proxy.js`) | Niente `unsafe-inline` negli script. A questo si aggiungono HSTS, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy` e `Permissions-Policy`. |
| **Release Scope Guard** (`scripts/check-pr-release-scope.mjs`) | Controllo CI obbligatorio: blocca le PR che toccano percorsi sensibili (Stripe, database, autenticazione, eventi) senza una revisione esplicita. |

---

## 10. Analytics e monitoraggio

| Tecnologia | A cosa serve |
|---|---|
| **PostHog** (`posthog-js`, `posthog-node`) | Analytics di prodotto (funnel di upload, upsell, download), soggetta a consenso cookie. Eventi lato server per azioni critiche e sicurezza. |
| **Google Analytics 4** | Facoltativa, solo con consenso marketing. Disattivata finché non viene configurata. |
| **Sentry** (`@sentry/nextjs` 11.23) | Errori lato browser (`instrumentation-client.js`) e lato server (`instrumentation.js` → `onRequestError`). Ambienti `production` e `preview` distinti, tunnel su `/sentry-tunnel`. Le source map non vengono ancora caricate (manca `SENTRY_AUTH_TOKEN`). |
| **Ops alert** (`lib/server/ops-alerts.js`) | Email di allerta per guasti dei cron, pulizie parziali e report di retention. |

---

## 11. Lingue e SEO

| Elemento | A cosa serve |
|---|---|
| **i18n fatta in casa** (`lib/i18n/`) | 6 lingue: en, de, it, fr, es, pt-BR. Dizionari in `lib/i18n/dictionaries.js`, con l'inglese come lingua di ripiego. Lingua scelta dal prefisso URL, da un cookie o da `Accept-Language`. |
| **Next.js Metadata API** | Title, description, hreflang e Open Graph per lingua; immagini OG generate (`app/[locale]/opengraph-image.js`). |
| **sitemap.js / robots.js / llms.txt** | Indicizzazione. Le room (`/event/*`), la dashboard e le API sono escluse. |
| **IndexNow** | Notifica rapida delle nuove URL ai motori di ricerca (chiave in `public/`). |

---

## 12. Job pianificati (Vercel Cron, `vercel.json`)

| Job | Quando (UTC) | A cosa serve |
|---|---|---|
| `notify-photo-digest` | ogni ora | Email riepilogo delle nuove foto all'organizzatore |
| `reconcile-videos` | ogni 15 min | Riallinea i video bloccati con lo stato reale su Mux |
| `cleanup-gallery-downloads` | 03:00 | Pulizia dei vecchi job di export |
| `cleanup-blob-uploads` | 04:00 | Pulizia degli upload Blob abbandonati |
| `check-billing-health` | 05:00 | Controllo di coerenza degli abbonamenti Stripe |
| `cleanup-photo-derivatives` | 06:00 | Pulizia delle versioni ridotte orfane |
| `cleanup-local-upload-sessions` | 07:00 | Pulizia delle sessioni di upload scadute |
| `notify-event-expiring` | 08:00 | Promemoria di scadenza (T-30, T-7, T0) |
| `mark-expired-events` | 09:00 | Segna gli eventi scaduti (reversibile) |
| `delete-expired-events` | 10:00 | Cancellazione 15 giorni dopo la scadenza. **Spenta** finché non si imposta `EXPIRED_EVENT_DELETION_ENABLED_AT` (vedi `docs/retention-policy.md`). |

Tutti i cron sono protetti da `CRON_SECRET`.

---

## 13. Test, CI e rilascio

| Tecnologia | A cosa serve |
|---|---|
| **Vitest** 4 | Circa 3.850 test in `tests/`: unitari, contratti sul sorgente, sicurezza, i18n, route. `npm test`. |
| **GitHub Actions** (`.github/workflows/ci.yml`) | Su ogni PR e ogni push a `main` esegue `npm ci` → `prisma generate` → `npm test` → `npm run build`. |
| **Ruleset `main-required-checks`** | `main` accetta solo PR con `test-and-build` e `guard` verdi. |
| **Vercel** | Ogni PR produce un deploy di anteprima (protetto da Vercel Authentication); ogni merge su `main` va in produzione su `snaprooms.app`. Il rollback si fa da Vercel con «Promote» sul deploy precedente. |

---

## 14. Ambienti

| Ambiente | Dove | Note |
|---|---|---|
| **Produzione** | `snaprooms.app` (Vercel, `fra1`) | Neon branch di produzione, Mux di produzione, Stripe live |
| **Anteprima** | un URL Vercel per ogni PR | Neon branch `preview` (fotoApp-eu, Francoforte), Mux di anteprima, Stripe test, Sentry `preview` |
| **Locale** | `npm run dev` (porta 3000) | Le variabili arrivano da `.env` locale; Turbopack di default |

---

## 15. Igiene delle dipendenze

Il 7 dicembre 2026 sono stati rimossi 31 componenti `components/ui/` mai importati e 32 dipendenze non usate: residui del template iniziale e un'aggiunta in blocco di agosto 2026. Tra queste:

- `mongodb`, `axios`, `effect`, `uuid`, `fast-check`, `@tanstack/react-table`, `@upstash/ratelimit`;
- `react-hook-form`, `@hookform/resolvers`, `sonner`, `next-themes`;
- `cmdk`, `vaul`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`;
- 14 pacchetti `@radix-ui/*`.

Prima di aggiungere una dipendenza, verifica che venga davvero importata. Se si aggiunge un componente shadcn, installa solo quello che serve.

---

## Dove approfondire

- `docs/security.md`: sicurezza
- `docs/billing.md`: pagamenti
- `docs/retention-policy.md`: conservazione e cancellazione
- `docs/testing.md`: test
- `docs/production-deploy-checklist.md`: deploy in produzione
- `docs/effective-event-access-state.md`: diritti dei piani
- `PRD-snaprooms.md`: requisiti di prodotto
