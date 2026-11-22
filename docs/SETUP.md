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
| `pnpm db:seed` | Insert or refresh the demo listings (safe to repeat) |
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

On such a server `/dev/mail` is a 404 and the file email provider is off by default.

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
