# SnapRooms

SnapRooms is a SaaS photo-sharing platform for events. An organizer creates
an event, shares a QR code or link, and guests upload photos from their
phones in a browser — no app install, no guest account. Uploads land in a
shared gallery the organizer manages from a dashboard.

This README is a developer-facing map of the repository: architecture,
environments, local setup, and the operational rules that keep Production
safe. It documents only what is verifiable in this repository — where the
repository and this document disagree, the repository wins.

## What SnapRooms Does

```
Organizer creates event
  → shares QR code / link
  → guest opens the Guest Room (no app, no account)
  → guest uploads photo(s)
  → photo appears in the shared gallery
  → organizer manages the event and its photos from the dashboard
```

Primary use cases (verified against the product's marketing pages and
copy): weddings, birthdays, private parties, graduations, baptisms /
communions / confirmations, and corporate events — serving both individual
hosts and professionals (photographers, wedding/event planners, venues)
who run these events for clients.

## Architecture

- **Next.js (App Router)** application, deployed to **Vercel**.
- Every API path has its own App Router file under `app/api/**`; the
  logic lives in dedicated server modules — `lib/server/event-routes.js`
  (events), `lib/server/owner-routes.js` (owner auth, dashboard, moments,
  cover, private delivery, photographer links),
  `lib/server/admin-routes.js`, `lib/server/photographer-upload-routes.js`
  and `lib/server/stripe-webhook/*` (Stripe handlers split by event type).
  The legacy catch-all [`app/api/[[...path]]/route.js`](app/api/%5B%5B...path%5D%5D/route.js)
  now only serves `GET /api` and the JSON 404 for unknown paths.
- **Prisma** ORM against **PostgreSQL** (Neon) is the Production
  persistence layer. A repository abstraction (`lib/server/gallery-repository.js`)
  can also run against a local JSON fixture (`data/mock-db.json`) when no
  database is configured — see [Local Development](#local-development).
- **Vercel Blob** stores uploaded photos; **Sharp** generates watermark
  and download derivatives server-side. Guest **videos** are uploaded
  directly to **Mux** (transcoding, poster, HLS/MP4), driven by its
  webhook (`/api/webhooks/mux`).
- **Stripe** Checkout + webhooks handle billing (event-level and
  account-level upgrades, Original Quality unlocks).
- `proxy.js` (Next 16 rename of `middleware.js`, Node.js runtime) handles
  locale detection/redirects for public marketing pages and sets a
  per-request CSP nonce on every HTML response; it leaves the API untouched.
- **i18n**: the server sends each page only the dictionary namespaces its
  client components use (`<I18nNamespaces>`, `lib/i18n/dictionary-subset.js`);
  no dictionary is bundled into client JavaScript.
- **Sentry** captures client and server errors (`instrumentation-client.js`,
  `instrumentation.js` → `onRequestError`).

## Technology Stack

| Area | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack builds), React 19 |
| Language | JavaScript (`.js`/`.jsx`); `tsconfig.json` enables Next.js type-checking at build time |
| Styling / UI | Tailwind CSS, shadcn/ui (Radix UI primitives) |
| Database / ORM | PostgreSQL (Neon), Prisma |
| Object storage | Vercel Blob (photos), Mux (videos) |
| Payments | Stripe (Checkout + webhooks) |
| Rate limiting / bot protection | Upstash Redis (in-memory fallback), Cloudflare Turnstile |
| Transactional email | Resend |
| Analytics / monitoring | PostHog (client + server), optional GA4 (consent-gated), Sentry |
| Testing | Vitest |
| Deployment | Vercel (Git integration); GitHub Actions for CI |

## Repository Structure

```
app/            Next.js App Router: pages, dashboard, API route handlers
  api/          Route handlers — see Architecture
  [locale]/     Localized public marketing pages (en/de/it/fr/es/pt-BR)
  dashboard/    Owner dashboard (login, analytics, password setup/reset)
components/     UI components (marketing/, ui/ = shadcn primitives)
lib/            Application logic
  server/       Server-only modules (auth, billing, storage, Stripe, rate limiting, CSRF)
  analytics/    PostHog + internal event tracking
  i18n/         Locale config, dictionaries and per-page namespace subsets
hooks/          Shared React hooks
prisma/         schema.prisma, active migrations, and an archived legacy migration history
public/         Static assets, brand assets, marketing placeholder images
scripts/        Operational/maintenance scripts (see Operational Tooling)
tests/          Vitest test suite
docs/           Operational runbooks and design docs (see Additional Documentation)
proxy.js        Locale detection/redirect for marketing routes + per-request CSP nonce
```

## Environments

SnapRooms runs in three distinct environments. They are never
interchangeable:

| Environment | Where | Database | Notes |
|---|---|---|---|
| Development | Local machine | Local JSON fixture, or a developer's own Postgres instance | `npm run dev` |
| Preview | Vercel Preview deployments | Isolated from Production | Created per branch/PR by Vercel's Git integration |
| Production | `https://snaprooms.app` | Production Postgres (Neon) | Deployed from `main` |

**Never assume Preview and Production share interchangeable credentials or
signing secrets.** In particular, Stripe webhook signing secrets
(`STRIPE_WEBHOOK_SECRET`) are environment-specific: a Sandbox/test-mode
Stripe webhook destination must never be configured to sign against a
Production secret, or vice versa. Each environment's Stripe webhook
endpoint (Production: `POST /api/stripe/webhook` on `snaprooms.app`) must
use the signing secret issued for that exact destination.

## Local Development

```bash
git clone <repository-url>
cd fotowebApp   # or your clone directory — avoid iCloud-synced Desktop/Documents paths (see below)

npm install

# Provision environment variables (see Environment Configuration).
# No .env.example is committed to this repository — obtain values for
# the variables you need from your team's secret storage.

npm run dev     # starts the dev server on http://localhost:3000
npm test        # Vitest suite
npm run build   # production build
```

Notes:

- With no database configured, the app falls back to a local JSON data
  driver (`data/mock-db.json`) so the UI is usable with zero setup. Set
  `DATABASE_URL` (and `DATA_ACCESS_DRIVER=prisma` to force it) to develop
  against a real Postgres instance.
- `postinstall` runs `prisma generate` automatically.
- Repositories that undergo frequent automated/editor writes (this one
  included) should not live inside a cloud-synchronized Desktop/Documents
  folder (e.g. iCloud Drive) — filesystem reconciliation there can create
  conflicting duplicate files. `~/Developer/fotowebApp` is a reasonable
  local location.

## Environment Configuration

Variable **names** only — no values are included here or should ever be
committed to the repository.

**Database**

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Required |
| `DIRECT_URL` | Required by Prisma migrations |
| `DATA_ACCESS_DRIVER` | Optional (`local` \| `prisma`); auto-detects if unset |

**Storage**

| Variable | Notes |
|---|---|
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob |

**Video (Mux)** — room videos; without these, video uploads return 503 and photos are unaffected

| Variable | Notes |
|---|---|
| `MUX_TOKEN_ID` / `MUX_TOKEN_SECRET` | Mux access token with Video read+write |
| `MUX_WEBHOOK_SECRET` | Signing secret of the webhook pointing at `/api/webhooks/mux` — environment-specific |

**Stripe**

| Variable | Notes |
|---|---|
| `STRIPE_SECRET_KEY` | |
| `STRIPE_WEBHOOK_SECRET` | Environment-specific — see [Environments](#environments) |
| `STRIPE_PRICE_ID_PRO_EVENT` | |
| `STRIPE_PRICE_ID_WEDDING_PRO` | |
| `STRIPE_PRICE_ID_PROFESSIONAL` | |
| `STRIPE_PRICE_ID_PROFESSIONAL_ANNUAL` | |
| `STRIPE_PRICE_ID_EXTRA_EVENT` | |
| `STRIPE_PRICE_ID_HIGH_QUALITY_DOWNLOAD` | Original Quality unlock |
| `STRIPE_ORDERING_GUARD_ENABLED` | Optional flag |
| `NEXT_PUBLIC_EXTRA_EVENT_PRICE_LABEL` | Display label |

**Rate limiting**

| Variable | Notes |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Recommended in Production; falls back to in-memory without it |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended in Production |

**Email**

| Variable | Notes |
|---|---|
| `RESEND_API_KEY` | |
| `RESEND_FROM_EMAIL` | |
| `OPS_ALERT_EMAIL` | |

**Bot protection (Cloudflare Turnstile)**

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Widget site key. Unset → no challenge (dev) |
| `TURNSTILE_SECRET_KEY` | Server secret. Unset → room creation skips the check |

**Analytics**

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_POSTHOG_KEY` | |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` | Optional. GA4 stays off unless set; loads only after marketing consent (see `docs/ga4-consent-setup.md`) |
| `NEXT_PUBLIC_POSTHOG_HOST` | Optional, has a default. Public ingestion host only — never used for privileged queries. |
| `POSTHOG_PERSONAL_API_KEY` | Server-only. Least-privilege, query-scoped Personal API Key. Never exposed to the client. Required for `GET /api/admin/metrics/traffic`. |
| `POSTHOG_PROJECT_ID` | Server-only. The PostHog project ID the above key can query. |
| `POSTHOG_API_HOST` | Server-only. Optional, defaults to `https://us.posthog.com`. This is PostHog's privileged Query API host, distinct from `NEXT_PUBLIC_POSTHOG_HOST` — set to `https://eu.posthog.com` if the project is EU-hosted. |

**Error monitoring (Sentry)**

| Variable | Notes |
|---|---|
| `SENTRY_DSN` | Server-side DSN (Production + Preview) |
| `NEXT_PUBLIC_SENTRY_DSN` | Client-side DSN (Production + Preview) |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Optional; enable source-map upload at build time |

**Auth / security**

| Variable | Notes |
|---|---|
| `CSRF_SECRET` | Required in Production; app fails closed if missing |
| `ALLOWED_ORIGINS` | |
| `CORS_ORIGINS` | |
| `ADMIN_AUTH_DRIVER` | |
| `ADMIN_PASSWORD` | Optional |
| `ADMIN_SESSION_SECRET` | |
| `OWNER_SESSION_SECRET` | |
| `CRON_SECRET` | Protects `/api/cron/*` |

**App URLs**

| Variable | Notes |
|---|---|
| `APP_URL` | Used by operational scripts (e.g. the incident tool) |
| `NEXT_PUBLIC_APP_URL` | |
| `NEXT_PUBLIC_BASE_URL` | |
| `VERCEL`, `VERCEL_URL` | Provided by the Vercel runtime |

**Operational tooling**

| Variable | Notes |
|---|---|
| `DB_HEALTH_TIMEOUT_MS` | Optional, `scripts/check-db-connection.js` |
| `DEBUG_REQUEST_LOGS` | Optional. `1` turns on per-request diagnostic logs (`lib/server/debug-log.js`); off by default |
| `EXPIRED_EVENT_DELETION_ENABLED_AT` | Optional ISO date. Unset → the `delete-expired-events` cron is a dry run; see `docs/retention-policy.md` |
| `INCIDENT_TEST_ENV` | Required by `scripts/incident-test-reset-flow.mjs`; must be `development` or `preview` |

## Database & Prisma

- Schema: [`prisma/schema.prisma`](prisma/schema.prisma).
- Active migration history: `prisma/migrations/` (a single squashed
  baseline plus incremental migrations going forward).
- `prisma/migrations-legacy/` is an **archive only** — historical
  pre-squash migrations kept for audit. Prisma must never be pointed at
  it; see [`prisma/migrations-legacy/README.md`](prisma/migrations-legacy/README.md).

```bash
npm run prisma:generate        # generate the Prisma client
npm run prisma:migrate:dev     # create/apply a migration locally (LOCAL only — never Preview/Production)
npm run db:migrate:preview     # apply pending migrations to Preview (guarded — see below)
npm run db:migrate:production  # apply pending migrations to Production (guarded — see below)
npm run db:health              # scripts/check-db-connection.js — connectivity check
```

Production and Preview migrations require a controlled, explicit workflow —
never a casual `prisma db push`, and never `prisma migrate deploy` invoked
directly. `npm run db:migrate:preview` / `npm run db:migrate:production`
(implemented in [`scripts/run-migration-safe.sh`](scripts/run-migration-safe.sh))
are the only approved paths: each one runs
[`scripts/db-migration-preflight.cjs`](scripts/db-migration-preflight.cjs) first
and fails closed — refusing to run `prisma migrate deploy` at all — unless the
connection is proven to be the correct environment's Neon endpoint, non-pooled,
and authenticated as the owner-capable migration role (never the least-privilege
runtime role behind `DATABASE_URL`). Follow
[`docs/production-deploy-checklist.md`](docs/production-deploy-checklist.md)
and the schema-change checklist in
[`docs/testing.md`](docs/testing.md#prisma-schema-changes): a migration
file must exist for every `schema.prisma` change, the guarded wrapper must be
run and verified with `prisma migrate status`, and critical flows
(`/api/health/db`, dashboard login) must be smoke-tested afterward. Avoid
destructive schema operations unless explicitly reviewed and justified —
Production data is preserved by default.

## Photo Upload & Storage

Guest and photographer uploads are validated, stored in **Vercel Blob**,
and persisted as `Photo` records (Prisma) referencing the owning `Event`.
The gallery reads from that same store. On the Free plan, downloaded
photos are watermarked (`lib/server/watermark.js`); paid tiers and the
Original Quality unlock serve unwatermarked, full-resolution derivatives
(`lib/server/download-derivative.js`, `lib/server/display-derivative.js`).
Gallery-wide downloads stream a ZIP synchronously (`/api/download/gallery`)
in parts of 200 photos (`lib/server/gallery-zip-parts.js`), so large
galleries are never truncated; the older async `GalleryDownloadJob` export
is disabled and its leftovers are cleaned up by a scheduled cron job.
Guest videos are capped at 60 s / 150 MB, 500 per event (`lib/video-limits.js`).

## Billing & Stripe

Billing is two-dimensional and enforced server-side:

- **Account-level plan** (`Owner`): `free`, `professional`, `business`,
  or the legacy `pro`.
- **Event-level tier** (`Event.billingTier`): `null` (Free), `pro_event`,
  or `wedding_pro`.
- **Extra Free Event** credits and a one-off **Original Quality**
  download unlock exist alongside the recurring tiers.

Checkout is created via `POST /api/stripe/checkout-session`; fulfillment
happens in the `POST /api/stripe/webhook` handler, verified by Stripe's
signature; the route dispatches by event type to
`lib/server/stripe-webhook/{checkout,subscription,invoice}.js`. Transactional billing emails are documented in
[`docs/billing.md`](docs/billing.md).

This README intentionally does not list prices or plan copy — those
change independently of the code. Treat `docs/billing.md`, `lib/pricing-config.js`,
and the live `/pricing` page as the source of truth.

## Security

Summarized from [`docs/security.md`](docs/security.md) (authoritative):

- **CSRF**: owner/admin cookie-authenticated mutating endpoints require an
  `Origin`/`Referer` check plus a stateless, HMAC-signed `X-CSRF-Token`
  (2-hour TTL), fetched from `GET /api/csrf`. The Stripe webhook and
  public guest-upload endpoints are explicitly excluded (verified by
  other means).
- **Rate limiting**: category-based limits (`lib/server/rate-limiter.js`)
  backed by Upstash Redis in Production, with an in-memory fallback.
- **Security headers**: HSTS, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff` and `Permissions-Policy` are set
  globally in `next.config.js`; the `Content-Security-Policy` (per-request
  nonce, no `unsafe-inline` scripts) is set in `proxy.js`.
- **Login redirects** only accept allowlisted internal paths
  (`lib/safe-redirect.js`).
- **Session/auth**: separate owner and admin cookie-session mechanisms
  (`lib/server/owner-auth.js`, `lib/server/admin-auth.js`).
- **Environment isolation**: see [Environments](#environments).

## Testing

```bash
npm test        # Vitest — full suite
npm run build   # production build (also type-checks via tsconfig.json)
```

The suite is pure/unit and contract-style — no live database or network
calls. Stripe checkout and webhook fulfillment are covered with mocked
Prisma/Stripe clients. See [`docs/testing.md`](docs/testing.md) for what
is covered and when tests must be updated (pricing/entitlement changes,
retention rules, checkout/webhook validation).

## Development Workflow

The workflow this repository follows for non-trivial changes:

```
audit → plan → implementation → targeted tests → full test suite → build
  → diff audit → Preview deployment → QA → controlled Production release
```

In practice: verify the current repository state before changing
anything, keep diffs scoped to what was planned, run the specific tests
for the change before the full suite, confirm `npm run build` succeeds,
review the actual diff against what was intended, and let Preview/QA
precede any Production-affecting release.

## Deployment

- Vercel's Git integration deploys automatically: pushes to `main`
  deploy to Production; branches/PRs get isolated Preview deployments.
- GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))
  runs on push/PR: install, `prisma generate`, `npm test`, `npm run build`.
  It does not deploy.
- Scheduled jobs are defined in [`vercel.json`](vercel.json) (Vercel Cron,
  protected by `CRON_SECRET`): gallery-download, blob-upload,
  photo-derivative and local-upload-session cleanups, billing-health check,
  photo digest emails, video reconciliation (every 15 min), expiry
  reminders, expired-event marking and expired-event deletion (dry run
  unless `EXPIRED_EVENT_DELETION_ENABLED_AT` is set).
- Release verification: check out or confirm the exact commit SHA being
  deployed, wait for CI to pass, then confirm the Vercel deployment
  status for that SHA before treating a release as complete.

## Health & Observability

- `GET /api/health/db` — Prisma connectivity check, `{"status":"ok"}` or
  `503`. See the incident runbook:
  [`docs/incident-db-unavailable.md`](docs/incident-db-unavailable.md).
- `scripts/check-db-connection.js` (`npm run db:health`) — the same
  check, runnable locally/manually.
- PostHog captures client- and server-side product analytics
  (`lib/analytics/`); `security_check_degraded` flags Turnstile fail-open.
- Sentry captures client and server errors (environments `production` /
  `preview`).
- Per-request diagnostic logs are off by default; set
  `DEBUG_REQUEST_LOGS=1` to enable them. Requests slower than 2 s log
  `[timing-slow]`, slower than 10 s `[timing-critical]`.
- `OPS_ALERT_EMAIL` receives operational alerts via
  `lib/server/ops-alerts.js`.

## Operational Tooling

`scripts/` holds maintenance and diagnostic scripts, not application code:

| Script | Purpose |
|---|---|
| `scripts/check-db-connection.js` | Database connectivity check (`npm run db:health`) |
| `scripts/migrate-local-json-to-prisma.js` | One-time local-JSON → Prisma import (dry-run by default; `--execute` to write) |
| `scripts/backfill-display-derivatives.cjs` | Backfills display derivatives for existing photos |
| `scripts/incident-test-reset-flow.mjs` | Exercises the owner password setup/reset flow against a disposable test identity |

`scripts/incident-test-reset-flow.mjs` is Development/Preview-only by
design: it requires an explicit `APP_URL` (no default), refuses any
Production-looking host or `NODE_ENV`, requires `INCIDENT_TEST_ENV` to be
explicitly `development` or `preview`, only mutates data with `--execute`,
and only ever touches a single dedicated test identity. Full details:
[`docs/incident-test-reset-flow.md`](docs/incident-test-reset-flow.md).

## Localization

Public marketing pages are localized for six locales, configured in
[`lib/i18n/config.js`](lib/i18n/config.js):

`en` (default), `de`, `it`, `fr`, `es`, `pt-BR`

`proxy.js` detects and redirects unprefixed public marketing paths
to a locale-prefixed URL and persists the choice in a cookie; the API,
dashboard, admin, and event/guest routes are explicitly excluded from
locale redirection.

## Production Safety Rules

- Never run destructive or data-mutating tests against Production.
- Never complete a real Stripe payment against Production as part of a
  routine smoke test.
- Never commit or print secrets, credentials, or connection strings.
- Never force-push to `main`.
- Every Prisma schema change requires an explicit, reviewed migration —
  no ad hoc `prisma db push` against Production.
- Migrations against Preview/Production always go through
  `npm run db:migrate:preview` / `npm run db:migrate:production` — never
  `prisma migrate deploy` directly, and never the runtime `DATABASE_URL`
  for DDL. See [`scripts/db-migration-preflight.cjs`](scripts/db-migration-preflight.cjs).
- Functional changes go through a Preview deployment before Production.
- Verify the exact commit SHA behind any release before and after
  deploying it.
- After any Production deploy, confirm health with a read-only check
  (`GET /api/health/db`) — never a mutating one.
- Keep Development, Preview, and Production credentials and signing
  secrets strictly separate (see [Environments](#environments)).

## Additional Documentation

| Doc | Covers |
|---|---|
| [`docs/stack-tecnologico.md`](docs/stack-tecnologico.md) | Technology stack overview (Italian) |
| [`docs/security.md`](docs/security.md) | CSRF, rate limiting, protected/excluded endpoints |
| [`docs/testing.md`](docs/testing.md) | Test coverage map, schema-change checklist |
| [`docs/production-deploy-checklist.md`](docs/production-deploy-checklist.md) | Pre/post-deploy checklist |
| [`docs/billing.md`](docs/billing.md) | Transactional billing emails and triggers |
| [`docs/incident-db-unavailable.md`](docs/incident-db-unavailable.md) | Database-unavailable incident runbook |
| [`docs/incident-test-reset-flow.md`](docs/incident-test-reset-flow.md) | Incident reset-flow tool: safety contract and usage |
| [`docs/retention-policy.md`](docs/retention-policy.md) | Event/photo retention rules |
| [`docs/event-cover-policy.md`](docs/event-cover-policy.md) | Event cover image policy |
| [`docs/effective-event-access-state.md`](docs/effective-event-access-state.md) | Event access-state resolution logic |
| [`docs/legal-commerce-readiness.md`](docs/legal-commerce-readiness.md) | EU/Germany legal & commerce readiness |
| [`docs/cookie-policy.md`](docs/cookie-policy.md) | Cookie policy |
| [`docs/ga4-consent-setup.md`](docs/ga4-consent-setup.md) | Optional, consent-gated GA4 setup |
| [`docs/vercel-blob-upload-migration.md`](docs/vercel-blob-upload-migration.md) | Vercel Blob upload migration notes |
| [`docs/local-json-to-prisma-migration.md`](docs/local-json-to-prisma-migration.md) | Local-JSON → Prisma migration runbook |
| [`docs/postgres-switch-plan.md`](docs/postgres-switch-plan.md) | Historical: Prisma/Postgres switch plan |
| [`docs/postgres-cutover-checklist.md`](docs/postgres-cutover-checklist.md) | Historical: first Postgres cutover checklist |
| [`docs/snaprooms-vault.md`](docs/snaprooms-vault.md) | Product spec for a **planned, not-yet-built** retention add-on |
| [`docs/audit-tecnico-operativo-2026-05-20.md`](docs/audit-tecnico-operativo-2026-05-20.md) | Historical technical/operational audit |

## License / Status

Private repository (`package.json` `"private": true`). No open-source
license is published in this repository.
