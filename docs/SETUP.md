# Local Setup

## Prerequisites

- Node.js 24+ and pnpm (`corepack enable` or install pnpm 11+)
- Git
- Docker Desktop (needed from Phase 2 for the local database and email catcher)

## First run

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open http://localhost:3000.

The defaults in `.env.example` are safe: development mode, fictional demo listings, private access.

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

## Tests

```bash
pnpm test          # unit and component tests (Vitest)
pnpm test:e2e      # end-to-end tests on desktop, phone, and tablet (Playwright; starts the dev server)
pnpm lint
pnpm typecheck
pnpm build
```

The first e2e run needs browsers: `pnpm exec playwright install chromium webkit`.

## Troubleshooting

- **Styles look wrong after editing `globals.css`:** stop the dev server, delete `.next/`, and start it again.
- **The page keeps reloading by itself (dev server log shows "HMR hash mismatch"):** the dev build folder is stale. Stop the dev server, delete `.next/dev/`, and start it again. Avoid running `pnpm build` while `pnpm dev` is running.
