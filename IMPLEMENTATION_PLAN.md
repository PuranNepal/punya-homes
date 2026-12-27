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
| Simulated property alerts (dev emails viewable at `/dev/mail`) | Hosting and production database (D1; may cost money) |
| Admin interface | Domain name purchase |
| Compliance components with placeholder config | Brokerage phone, legal text, privacy policy (broker or attorney) |
| Tests, docs, deployment instructions | Public launch (broker approval + checklist) |
| Private staging deploy *if* a free tier is approved | SMS (approved provider + TCPA consent): not planned |

## 2. Phases

The build follows the phase order in the design spec ([§5.14](docs/superpowers/specs/2026-11-21-punya-homes-website-design.md)), which replaced the original Phase 0 outline (Docker, Mailpit and buyer accounts are no longer part of the design). Each phase gets its own detailed plan in [docs/superpowers/plans/](docs/superpowers/plans/) before it starts, and each needs the owner's approval before it starts.

| Phase | Scope | Status |
|---|---|---|
| 0 | Planning docs | ✅ Done |
| 1 | Setup, design system, navigation, homepage (with the provider interface and a minimal mock) | ✅ Done |
| 2 | Mock property database and search: 120-listing seed, mock provider, contract tests, search, filters, map/list, market pages | ✅ Done |
| 3 | Property details and inquiry forms: details page, contact panel, similar homes, all forms, lead storage, local CRM and outbox, notification emails | ✅ Done |
| 4 | Saved homes and saved searches: favorites on the device, `/saved`, save search with email confirmation, alert job, manage and unsubscribe links, deletion request (no buyer accounts) | ✅ Done |
| 5 | Mortgage calculator and agent profile: calculator, About, Buy a Home, legal placeholder pages (Contact was finished in Phase 3) | ✅ Done |
| 6 | Admin dashboard: admin sign-in, leads, showings, settings, data requests, dev tools | ✅ Done |
| 7 | IDX readiness: `authorized_idx` skeletons (API and widget), mock widget mode, capability-driven UI checks, activation guide | Not started |
| 8 | Testing, security review, private staging: headers and CSP, dependency audit, accessibility pass, deployment docs, launch checklist. Staging only after the host is approved (D1) | Not started |
| 9 | Production integration and launch, only after the approvals in [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md) | Not started |

## 3. External services and dependencies

| Service | Needed in | Cost assumption | Status |
|---|---|---|---|
| npm packages (Next.js, Prisma, Zod, Tailwind, Vitest, Playwright) | Phase 1+ | Free, open source | OK to use |
| Local Postgres via `prisma dev` (no Docker) | Phase 1+ | Free | In use |
| Map tiles (MapTiler, Stadia, Mapbox, etc.) | Phase 3 (optional) | Free tier possible; check terms | **D2** |
| Hosting + managed Postgres | Phase 8 | Free or low-cost tier possible | **D1** |
| Transactional email | Phase 9 (dev writes emails to `.dev-mail`) | Free tier possible | **D3** |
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
| D4 | Buyer sign-in method | **Resolved:** No buyer accounts; admin uses emailed sign-in links (built in-house, 2026-12-27) | Owner |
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
