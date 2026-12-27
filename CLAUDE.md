# CLAUDE.md — Punya Homes

Permanent instructions for anyone, human or AI, working in this repository. Read [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) first.

## What this is

A buyer lead-generation real estate website for Punya Nepal, REALTOR®, operating under **Realty ONE Group Music City** (Middle Tennessee). "Punya Homes" is a working brand name, **not a brokerage**. The site is built privately with fictional data and later connected to an authorized Realtracs IDX provider.

## Non-negotiable rules

1. **Never publish or deploy publicly** unless the owner explicitly says so and the launch gate in [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md) is complete.
2. **Never connect to unauthorized MLS data.** No scraping of Realtracs, Zillow, Realtor.com, or any listing site.
3. **Never invent third-party APIs.** Do not fabricate IDX, CRM, email, or map endpoints, auth schemes, or response formats. Implement vendor adapters only from the vendor's real documentation.
4. **Never expose secrets** in client code, logs, commits, or error messages. Secrets are read only on the server, from environment variables.
5. **Never use real buyer information** in development or tests.
6. **Never imply Punya Homes is a brokerage.** The brokerage name and phone must render wherever the compliance config requires.
7. **Never create fake testimonials, reviews, sales statistics, or awards.**
8. **Never claim regulatory compliance.** Say "designed with X in mind" or "pending verification."
9. **Never purchase or sign up for paid services** without explicit approval.
10. **Never send SMS** or enroll anyone in marketing without recorded, explicit consent and an approved provider.
11. **Never use listing photos or stock images** without a license. Dev uses generated placeholders.
12. **Do not claim the IDX integration is complete** until it has been tested against the actual approved provider.

## Architecture rules

- UI components **never import listing data directly**. All listing access goes through `PropertyDataProvider` (see [IDX_INTEGRATION.md](IDX_INTEGRATION.md)), resolved by a server-side factory from config.
- The UI must handle both provider kinds: `api` (native search UI) and `widget` (embedded vendor search).
- Lead and CRM logic never depends on a specific listing provider. Store listing references as `{ providerKey, listingId }`.
- All CRM access goes through `CrmProvider`. Leads are always saved locally first, then synced through an outbox.
- Listing-specific display rules (attribution, disclaimers, refresh intervals, cache TTL, fields allowed) come from **configuration**, never hard-coded.
- Mode is a runtime, server-side setting (`APP_MODE`). Never put mode or secrets in `NEXT_PUBLIC_*` variables.
- Demo data must be visibly labeled "Demo listing — fictional" everywhere it renders.

## Stack (see ARCHITECTURE.md)

Next.js (App Router) + React + TypeScript (strict) + Tailwind CSS · PostgreSQL + Prisma · in-house emailed sign-in links (admin only) · Zod · Vitest + Testing Library + Playwright · Prisma 7 local Postgres (`prisma dev`) for development (Docker Desktop cannot run on this machine without WSL).

## Conventions

- TypeScript `strict`. No `any` in domain or provider code.
- Validate every external input (forms, query strings, provider responses) with Zod at the boundary.
- Server-only modules import `server-only`.
- Every new provider must pass the shared provider contract tests.
- Keep changes small. Follow [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) phase by phase, and get approval before starting each phase.
- Update docs when architecture or configuration changes.

## Commands

```bash
pnpm db:up        # local Postgres (prisma dev; no Docker) — then db:migrate, db:seed
pnpm outbox:run   # process queued emails; dev emails are viewable at /dev/mail
pnpm alerts:run   # check saved searches once, queue and send due alerts (no scheduler yet)
pnpm demo:add-listing [--city franklin]   # dev only: add one new fictional listing to trigger an alert
pnpm dev          # local site at http://localhost:3000 (private, demo data)
pnpm test         # Vitest unit/component tests
pnpm test:db      # integration tests against the local database
pnpm test:e2e     # Playwright e2e (desktop, phone, tablet; needs db:up)
pnpm lint
pnpm typecheck    # next typegen && tsc --noEmit
pnpm build
```

Next.js 16 notes: the request gate is `src/proxy.ts` (`middleware` is deprecated). Read `node_modules/next/dist/docs/` before using unfamiliar Next APIs. Base CSS goes in `@layer base` so Tailwind utilities can override it. Setup details: [docs/SETUP.md](docs/SETUP.md).
