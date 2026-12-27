# Local Setup

## Prerequisites

- Node.js 24+ and pnpm (`corepack enable` or install pnpm 11+)
- Git
- No Docker needed: the local database is Prisma's built-in Postgres server (`prisma dev`, a real PostgreSQL 17 that runs inside Node).

## First run

```bash
pnpm install          # also generates the Prisma client and copies the map worker
cp .env.example .env.local
pnpm db:up            # start the local Postgres server (runs in the background)
pnpm db:migrate       # create the tables
pnpm db:seed          # load the 120 fictional demo listings
pnpm dev
```

Open http://localhost:3000.

The defaults in `.env.example` are safe: development mode, fictional demo listings, private access.

If `pnpm db:up` prints different ports than the defaults, copy the **TCP** URLs from `pnpm exec prisma dev ls` into `DATABASE_URL` and `SHADOW_DATABASE_URL` in `.env.local`.

The local database breaks (Postgres error `08P01`, "Connection terminated") when one process opens several connections at once, so in development each process uses a single connection (`DATABASE_POOL_MAX`, default `1` when `APP_MODE=development`). Requests then wait their turn for the database, so the parallel e2e run is slower than it would be with a pool. Production leaves the pool at the driver default unless `DATABASE_POOL_MAX` is set.

## Database commands

| Command | What it does |
|---|---|
| `pnpm db:up` / `pnpm db:down` | Start / stop the local Postgres server |
| `pnpm db:migrate` | Apply schema changes (creates a migration in development) |
| `pnpm db:seed` | Insert or refresh the demo listings and remove any added with `demo:add-listing` (safe to repeat) |
| `pnpm db:reset` | Wipe the database, re-apply migrations, and re-seed |

## Inquiries and email

- Inquiry forms (details pages and `/contact`) save the lead in the database first, then queue emails in an outbox. Emails are sent after the response, so a slow or failing mail provider never blocks a visitor.
- Under `pnpm dev` in development mode, emails are written to `.dev-mail/` and listed at http://localhost:3000/dev/mail (newest first). The page returns 404 everywhere else, including a hosted demo that runs `APP_MODE=development`, because it shows visitors' details.
- A failed email is retried later, with a growing wait (up to 5 attempts). There is no scheduler yet: retries happen only when the next inquiry is processed or when someone runs `pnpm outbox:run`.
- `pnpm outbox:run` processes any queued emails that are due. Safe to repeat: an email that was already sent is not sent again, even if marking it done failed (it stays reserved for 5 minutes and its id is logged; each message carries its outbox event id, so the dev file provider overwrites rather than duplicates).
- Production email is not enabled yet: it waits on decision D3 (email provider). Until then `EMAIL_PROVIDER` defaults to `none` in production and nothing is sent.

| Variable | Purpose |
|---|---|
| `TOKEN_SIGNING_SECRET` | Signs form tokens and keys IP hashes (min 32 chars). Only `pnpm dev` in development mode may run without it (a built-in, public fallback); a production server (`next start`, any hosted demo) refuses to start without it. |
| `EMAIL_PROVIDER` | `file` (default only under `pnpm dev` in development mode; writes `.dev-mail/`) or `none` (the default everywhere else). |
| `EMAIL_FROM` | From address on outgoing mail. |
| `AGENT_NOTIFICATION_EMAIL` | Where new-inquiry notifications go. Unset = no agent notification is sent. The e2e tests set it to a `.test` address. |

### Hosted demo settings

A password-protected family demo on a hosting service runs a production server (`next start`) with demo data. Set:

| Variable | Value |
|---|---|
| `APP_MODE` | `development` |
| `PROPERTY_DATA_PROVIDER` | `mock` |
| `PUBLIC_ACCESS` | `private` |
| `SITE_ACCESS_PASSWORD` | a password (min 8 chars) |
| `TOKEN_SIGNING_SECRET` | a random secret, 32+ chars (the server will not start without it) |
| `EMAIL_PROVIDER` | `none`, until an email provider is chosen (decision D3) |
| `SITE_URL` | the demo's public address, e.g. `https://your-demo.example.app` (required: links in emails are built from it) |

On such a server `/dev/mail` is a 404 and the file email provider is off by default.

## Saved homes and home alerts

- Saved homes (heart buttons, `/saved`) live in the visitor's browser only. Nothing is stored on the server until they press "Send to Punya".
- "Save this search" on `/search` saves the search and emails a confirmation link. Nothing is sent until the visitor opens it and clicks **Confirm alerts**. Opening any alert link (confirm, manage, unsubscribe) never changes anything by itself; only the buttons do.
- Alert emails carry a manage link, an unsubscribe link, and `List-Unsubscribe` / `List-Unsubscribe-Post` headers for one-click unsubscribe (RFC 8058). `/dev/mail/{id}` shows the headers.
- `/alerts/manage` emails a manage link to an address that has saved searches, and always shows the same message, so it reveals nothing about who has signed up.
- "Delete my information" records a request in `DataDeletionRequest` for Punya's team to complete, stops every alert at once, and invalidates all links already sent.
- `pnpm alerts:run` checks every due saved search once (instant: every run; daily: 24 h; weekly: 7 days), queues an email for each one with new homes, then processes the outbox. Safe to repeat: a search that was just checked is not due again, and a home is never sent twice for the same search.
- `pnpm demo:add-listing [--city franklin]` adds one new fictional `DEMO-####` listing, listed today, so a saved search has a new match. Development mode only. To try the whole flow: save a search, confirm it from `/dev/mail`, run `pnpm demo:add-listing`, wait 30 seconds (the demo data cache), then `pnpm alerts:run`.
- **Scheduling is not set up.** Running `alerts:run` on a timer depends on where the site is hosted (decision D1). Until then it runs only by hand.
- **Alert emails are off in production** until an email provider is chosen (decision D3): with `EMAIL_PROVIDER=none` nothing is sent.
- `SITE_URL` sets the address used in email links (default `http://localhost:3000`). A production server will not start without it.

## Admin

- The admin area is at `/admin`. Only emails listed in `ADMIN_EMAILS` (comma-separated, in `.env.local`) can sign in. Everyone else sees the same message and no email is written.
- Sign-in is an emailed one-time link (15 minutes, single use) plus a database session (12 hours). It is built in-house instead of Auth.js (owner decision, 2026-12-27: Auth.js 5 is beta and its Prisma adapter does not support Prisma 7). Opening the link shows a button; the button signs in.
- In development, request a link at `/admin/sign-in`, then open it from `/dev/mail`.
- `.dev-mail/` holds the raw sign-in links, so it is for local development only. Never point the file email provider at a shared location.
- `pnpm test:e2e` empties `.dev-mail/` before it starts, including any sign-in link you requested, so request a fresh one afterwards.
- A hosted demo needs a real email provider (decision D3) before anyone can sign in: without one, no sign-in email is sent.
- **Dev tools** (`/admin/dev`, local dev server only; a 404 anywhere else): run the saved-search alerts, process the email outbox, reseed the demo listings.
- Running the e2e tests starts the dev server with `ADMIN_EMAILS=admin@example.test`. A dev server that is already running keeps its own settings, so stop it first.

## Pages with placeholder copy

These pages carry a visible notice in every mode until their wording is approved:

| Page | Notice | Waiting on |
|---|---|---|
| `/privacy`, `/terms`, `/fair-housing`, `/accessibility` | Requires broker/legal review | Broker or attorney review (checklist C6, D1, D2) |
| `/buy` | Placeholder copy — requires owner and broker review | Owner and broker review |

`/about` shows `[TO CONFIRM: …]` markers for the introduction and portrait in development only, and nothing in their place in production. They fill in from `about.introduction`, `about.portraitUrl` and `about.portraitAlt` in `src/config/site-defaults.ts` (decision D13). The portrait must be a local image under `public/`. Page copy lives in `src/content/legal.ts`.

The mortgage calculator's starting values (a 6.5% rate, 0.7% property tax, $1,800 insurance) are examples only and are labeled that way. They are set in `MORTGAGE_DEFAULTS` in `src/domain/mortgage.ts`.

## What the banners mean

| Banner | Meaning |
|---|---|
| **PRIVATE PREVIEW — not a public website.** | The site is in private mode: search engines are told not to index it, and any host other than localhost requires `SITE_ACCESS_PASSWORD`. |
| **Demo data — fictional listings.** | Listings come from the mock provider. Every listing card also carries a **DEMO** badge. |
| **[TO CONFIRM: …]** markers | Business details not supplied yet (for example the brokerage phone). Visible only in development; hidden in production. |

## Private gate

- Running `pnpm dev` on `localhost` with no `SITE_ACCESS_PASSWORD`, the site opens directly.
- Everywhere else (`pnpm start`, any deployed demo, any host), `SITE_ACCESS_PASSWORD` is required. Without it, the site returns 503 and serves nothing. The decision does not trust the request's Host header.
- With a password set, the browser asks for it (any username).

## Search and map

- `/search` reads every filter from the address bar, so searches can be shared and the Back button works.
- The map uses OpenStreetMap's public tiles in development only (light use). Production needs an approved tile provider in `MAP_TILE_URL` / `MAP_TILE_ATTRIBUTION`; without one the map view is hidden.
- `MOCK_LATENCY_MS` and `MOCK_FAILURE_RATE` in `.env.local` simulate a slow or failing listing provider (development only).

## Tests

```bash
pnpm test          # unit and component tests (Vitest)
pnpm test:db       # database tests (needs pnpm db:up)
pnpm test:e2e      # end-to-end tests on desktop, phone, and tablet (needs pnpm db:up; starts the dev server)
pnpm lint
pnpm typecheck
pnpm build
```

The first e2e run needs browsers: `pnpm exec playwright install chromium webkit`.

### Manual check: database down

1. `pnpm db:down`
2. Open `/search`: it shows **We couldn't load homes right now.** with a **Try again** button.
3. Open `/`: the page still loads and the featured section shows **Featured homes will appear here.**
4. `pnpm db:up` and reload.

## Troubleshooting

- **Styles look wrong after editing `globals.css`:** stop the dev server, delete `.next/`, and start it again.
- **The page keeps reloading by itself (dev server log shows "HMR hash mismatch"):** the dev build folder is stale. Stop the dev server, delete `.next/dev/`, and start it again. Avoid running `pnpm build` while `pnpm dev` is running.
- **Map shows "Worker failed to load":** run `pnpm install` (or `node scripts/copy-maplibre-worker.mjs`) to copy the map worker into `public/vendor/`.
- **Search shows "We couldn't load homes right now." and `pnpm db:up` says "Lock file is already being held":** the local database server stopped but left a lock behind. Make sure no `prisma dev` process is running, delete the folder `%LOCALAPPDATA%\prisma-dev-nodejs\Data\durable-streams\punya-homes\server.lock.lock`, then run `pnpm db:up` again. Your data is kept.
