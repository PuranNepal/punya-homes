# Punya Homes — Implementation Plan

> **Superseded where it conflicts:** the approved design in [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](docs/superpowers/specs/2026-11-21-punya-homes-website-design.md) is authoritative (no buyer accounts, `PROPERTY_DATA_PROVIDER`, 120 demo listings, phases in its §5.14).

> Status: **Proposed.** Each phase starts only after owner approval.

## 1. What can be built now vs. what needs authorization

| Can build now (Development mode) | Needs a decision, approval, or authorization |
|---|---|
| Full app scaffold, config, and mode guard | Brand name "Punya Homes" (principal broker) |
| `PropertyDataProvider` interface + `MockPropertyProvider` | Real IDX data (Realtracs-approved vendor + agreement) |
| Fictional seed listings + placeholder images | IDX disclaimer, attribution, and display rules (from agreement) |
| Search, filters, detail pages, featured listings | Map tile provider and API key (D2) |
| All lead forms, consent capture, spam protection | Production email provider (D3) |
| Local CRM: leads, status, notes, tasks, showings | External CRM such as Follow Up Boss (account and API access) |
| Saved homes (on device), saved searches with email manage links | Real alert emails (email provider + consent text approval) |
| Simulated property alerts (to Mailpit) | Hosting and production database (D1; may cost money) |
| Admin interface | Domain name purchase |
| Compliance components with placeholder config | Brokerage phone, legal text, privacy policy (broker or attorney) |
| Tests, docs, deployment instructions | Public launch (broker approval + checklist) |
| Private staging deploy *if* a free tier is approved | SMS (approved provider + TCPA consent): not planned |

## 2. Phases

### Phase 0: Planning ✅ (this delivery)
Context, architecture, IDX plan, compliance checklist, CLAUDE.md.

### Phase 1: Foundation
- Scaffold Next.js + TypeScript (strict) + Tailwind + ESLint + Prettier.
- Docker Compose: Postgres + Mailpit. `.env.example` with no secrets.
- Zod-validated config module; `APP_MODE` / `PUBLIC_ACCESS` guard; private-mode gate, `noindex`, and demo banner.
- Base layout: header, footer, and `<BrokerageIdentification/>` driven by config (placeholders flagged "TO CONFIRM").
- Vitest + Playwright setup; CI workflow (lint, typecheck, test).
- **Done when:** the app runs locally behind the private gate, the guard tests pass, and the footer shows the brokerage block.

### Phase 2: Property data layer
- Domain types; `PropertyDataProvider` interface; factory.
- `DemoListing` Prisma models; seed of 120 fictional listings across target markets, with generated placeholder images.
- `MockPropertyProvider` with filtering, sort, pagination, simulated latency and errors, and a mock widget mode.
- Provider contract test suite. `ApiIdxProvider` and `WidgetIdxProvider` skeletons that throw `NotConfigured`.
- Listing service: field restrictions, attribution injection, cache hooks.
- **Done when:** contract tests pass for the mock provider and no UI code imports seed data.

### Phase 3: Search and listing pages
- Home page: hero, market quick links, featured listings, and calls to action.
- Search page: filters (location, price, beds, baths, type, sqft, year, status), URL-synced state, sort, pagination, empty and error states.
- Listing detail page: gallery, facts, description, features, attribution, disclaimer, "Request info" and "Schedule a showing" calls to action.
- Market pages generated from market config.
- Map view behind the `MapProvider` interface (a placeholder until D2 is decided).
- Widget-mode layout path tested with the mock widget.
- **Done when:** the E2E flow search → detail works, plus accessibility checks (axe) on key pages.

### Phase 4: Lead capture and local CRM
- Forms: Contact, Showing request, Property info, Ask a question, Buyer consultation, Alert request.
- Server actions with Zod, honeypot, timing check, rate limit; consent checkboxes (unchecked by default) saved as a `ConsentRecord`.
- `Lead`, `Inquiry`, `ShowingRequest`, `Activity`, `FollowUpTask` models; `CrmProvider` + `LocalCrmProvider` + outbox.
- Agent notification email and visitor confirmation email (to Mailpit in dev).
- **Done when:** each form creates the correct records; spam and rate-limit tests pass; nothing is lost if sync fails.

### Phase 5: Buyer accounts
- No buyer accounts (design §4.2): saved searches confirmed by email, managed through secure links.
- Favorites, saved searches, and alert preferences; an "unavailable listing" state.
- Simulated alert job (manual trigger plus scheduled in dev) that sends to Mailpit only.
- Account self-service: view and export my data, delete my account.
- **Done when:** E2E sign in → favorite → saved search → alert email appears in Mailpit.

### Phase 6: Admin interface
- `/admin` with server-enforced `ADMIN` role.
- Leads list with filters, lead detail (inquiries, activity, notes, tasks, showings), status changes.
- Demo listing management (dev only); site and compliance settings editor; data deletion request handling; audit log.
- **Done when:** the admin E2E flow works and non-admins are blocked server-side (tested).

### Phase 7: Hardening and documentation
- Security headers and CSP; dependency audit; rate limits on auth.
- Privacy policy, terms, fair housing, and accessibility statement pages, with placeholder text marked **"Requires broker/legal review."**
- SEO: metadata, sitemap (disabled while private), structured data (only where accurate).
- Performance pass; full test run.
- Docs: `docs/SETUP.md`, `docs/DEPLOYMENT.md`, `docs/LAUNCH_CHECKLIST.md`.
- **Done when:** all tests are green and the docs let a new developer run it from scratch.

### Phase 8: Private staging (needs approval: D1)
- Deploy to the chosen host with `APP_MODE=development` and `PUBLIC_ACCESS=private`.
- Managed Postgres; secrets in the host's secret store.
- Share the password-protected preview with the owner and broker for review.

### Phase 9: IDX integration (needs authorization)
- Follow [IDX_INTEGRATION.md §5](IDX_INTEGRATION.md). Choose a production email provider and, optionally, a CRM adapter.

### Phase 10: Launch (needs broker approval)
- Complete [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md). Connect the domain, set HTTPS, set `PUBLIC_ACCESS=public` and `LAUNCH_APPROVED=true`, turn on monitoring.

## 3. External services and dependencies

| Service | Needed in | Cost assumption | Status |
|---|---|---|---|
| npm packages (Next.js, Prisma, Auth.js, Zod, Tailwind, Vitest, Playwright) | Phase 1+ | Free, open source | OK to use |
| Docker (Postgres, Mailpit images) | Phase 1+ | Free | Installed |
| Map tiles (MapTiler, Stadia, Mapbox, etc.) | Phase 3 (optional) | Free tier possible; check terms | **D2** |
| Hosting + managed Postgres | Phase 8 | Free or low-cost tier possible | **D1** |
| Transactional email | Phase 9 (dev uses Mailpit) | Free tier possible | **D3** |
| Cloudflare Turnstile (optional anti-spam) | Phase 4+ | Free | **D7** |
| IDX vendor | Phase 9 | Usually paid | **D5** |
| CRM (Follow Up Boss or brokerage CRM) | Optional | Paid | **D6** |
| Domain | Phase 10 | Paid (small) | **D8** |
| Error monitoring (e.g. Sentry free tier) | Phase 10 | Free tier | Later |

## 4. Unresolved decisions

| ID | Decision | Recommendation | Who decides |
|---|---|---|---|
| D1 | Hosting platform + Postgres host | Pick after IDX vendor terms are known; Vercel + Neon or Render are both reasonable | Owner |
| D2 | Map tile provider | MapLibre + a free-tier vector tile provider; optional in Phase 3 | Owner |
| D3 | Production email provider | Postmark or Resend | Owner |
| D4 | Buyer sign-in method | Magic link (no passwords stored); add Google sign-in later if wanted | Owner |
| D5 | IDX vendor and kind (API vs. widget) | Gather 2–3 Realtracs-approved vendors and compare against §6 of IDX_INTEGRATION.md | Owner + broker |
| D6 | CRM | Local CRM first; external only if the brokerage requires or prefers one | Owner + broker |
| D7 | CAPTCHA / Turnstile | Start with honeypot + rate limit; add Turnstile if spam appears | Dev |
| D8 | Domain name | After brand approval | Owner + broker |
| D9 | Brand approval for "Punya Homes" and logo | — | Principal broker |
| D10 | Brokerage phone, address, any required Realty ONE Group logo or branding | Obtain from the brokerage | Broker |
| D11 | Should viewing listing details require registration? | No registration wall at first; prompt softly to save favorites | Owner (subject to IDX rules) |
| D12 | Additional languages (e.g. Nepali, Spanish) | Design for i18n; English only at launch | Owner |
| D13 | Agent headshot, bio, and contact details | Provided by owner | Owner |
| D14 | Buyer-representation workflow for showing requests (written agreement before touring) | Showing-request confirmation explains next steps; confirm wording with broker | Broker |

## 5. Risks

- **IDX vendor constraints** (widget-only, no SEO, no caching) may limit custom UI. This is mitigated by the widget-mode path.
- **Branding rejection** may require a rename. Brand text and logo are config values.
- **Cost creep.** Every paid service requires explicit approval.
- **Compliance drift.** Rules change, so they are re-verified at launch and periodically; see the checklist.
