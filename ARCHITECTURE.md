# Punya Homes — Architecture

> **Superseded where it conflicts:** the approved design in [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](docs/superpowers/specs/2026-11-21-punya-homes-website-design.md) is authoritative (no buyer accounts, `PROPERTY_DATA_PROVIDER`, 120 demo listings, phases in its §5.14).

> Status: **Proposed. Awaiting owner approval.** Nothing here is built yet.

## 1. Design goals

1. **Plug-and-play listing data.** Replacing mock data with an authorized IDX provider is a config change plus one adapter. No UI rewrite.
2. **Separation of concerns.** Listing data, the UI, lead management, and CRM sync are independent layers.
3. **Private by default.** The site cannot go public by accident.
4. **Compliance through configuration.** Brokerage identification, disclaimers, and MLS display rules are config-driven and enforced in shared components.
5. **Low cost, low complexity.** One deployable app, one database, managed services only where they add clear value.

## 2. Technology choices

| Concern | Choice | Why | Status |
|---|---|---|---|
| Framework | **Next.js (App Router), current stable**, React, TypeScript strict | SSR and SEO for listing pages, server actions, one deployable | Recommended |
| Styling | **Tailwind CSS** + small in-house component set | Fast, consistent, no heavy UI kit | Recommended |
| Database | **PostgreSQL** | Reliable, JSON support for search criteria, widely hosted | Recommended |
| ORM | **Prisma** | Typed schema, migrations, seeding | Recommended |
| Validation | **Zod** | One schema shared by forms, server, and provider responses | Recommended |
| Auth | **In-house emailed one-time sign-in link** (15 minutes, single use) and a database session (12 hours), for **admins only** (`ADMIN_EMAILS`). No buyer accounts. Not Auth.js: owner decision 2026-12-27, because Auth.js 5 is still beta and its Prisma adapter does not support Prisma 7. | No passwords stored; only SHA-256 hashes of tokens stored; `requireAdmin()` re-checks the session and `ADMIN_EMAILS` on every admin page and action | Decided (owner, 2026-12-27) |
| Email | `EmailProvider` interface. Dev: **Mailpit** (local SMTP catcher). Prod: Postmark, Resend, or similar | No real emails in dev | Prod vendor undecided (D3) |
| Maps | `MapProvider` interface. Rendering with **MapLibre GL JS**; tile source decided later | Open-source renderer; tiles need a licensed provider | Undecided (D2) |
| Rate limiting | `RateLimiter` interface. Dev: in-memory. Prod: Postgres-backed or Redis | No extra infra until needed | Recommended |
| Spam prevention | Honeypot + minimum-time check + rate limit; optional Cloudflare Turnstile | Free, low friction | Recommended |
| Tests | **Vitest** (unit/contract), **Testing Library** (components), **Playwright** (e2e) | Standard, fast | Recommended |
| Local infra | **Prisma local Postgres** (`prisma dev`) now; Mailpit for email in Phase 3 | Docker Desktop needs WSL, which is not installed | Decided (Phase 2) |
| Hosting | Vercel, Render, Fly.io, or similar + managed Postgres (Neon, Supabase, Render) | Decide based on IDX data-security terms and cost | Undecided (D1) |

Exact package versions are pinned when scaffolding (Phase 1), not here.

## 3. High-level structure

```
┌──────────────────────────── Next.js app ────────────────────────────┐
│                                                                     │
│  UI (app/ routes, components)                                       │
│    Home · Search · Listing detail · Contact · Account · Admin       │
│    Shared compliance components: <BrokerageIdentification/>,        │
│    <IdxDisclaimer/>, <ListingAttribution/>, <DemoDataBanner/>       │
│                │                    │                    │          │
│                ▼                    ▼                    ▼          │
│  Listing service          Lead service             Account service  │
│  (server-only)            (server-only)            (favorites,      │
│        │                    │        │              saved searches) │
│        ▼                    ▼        ▼                    │          │
│  PropertyDataProvider   Prisma DB   CrmProvider ◄── outbox ┘         │
│   ├ MockPropertyProvider   (leads,   ├ LocalCrmProvider              │
│   ├ ApiIdxProvider*        consent,  └ <Vendor>CrmProvider*          │
│   └ WidgetIdxProvider*     audit)                                   │
│                                                                     │
│  Config & mode guard (server-only, validated at startup)            │
└─────────────────────────────────────────────────────────────────────┘
  * stub only until a vendor is authorized and its documentation is in hand
```

### Proposed directory layout

```
src/
  app/                      # routes (public site, /account, /admin, /api)
  components/
    ui/                     # generic UI
    listings/               # cards, filters, gallery (consume domain types only)
    compliance/             # brokerage ID, disclaimers, attribution, demo banner
    leads/                  # forms
  domain/                   # provider-agnostic types: Listing, SearchCriteria, Lead...
  server/
    config/                 # env parsing (Zod), mode guard, compliance config
    listings/
      provider.ts           # PropertyDataProvider interface + capabilities
      factory.ts            # picks provider from config
      mock/                 # MockPropertyProvider
      idx/                  # authorized IDX adapter skeletons: api + widget (no fabricated endpoints)
      contract.test.ts      # tests every provider must pass
    leads/                  # lead service, validation, spam, rate limit
    crm/                    # CrmProvider, LocalCrmProvider, outbox worker
    email/                  # EmailProvider + templates
    auth/                   # admin sign-in links, sessions, requireAdmin() (src/server/admin/)
prisma/
  schema.prisma
  seed/                     # fictional demo listings + generated placeholder images
tests/e2e/                  # Playwright
docs/                       # setup, deployment, launch checklist (later phases)
```

## 4. Configuration and modes

All configuration is **server-side and runtime-read**, validated by Zod when the app starts. If config is invalid, the app refuses to start.

| Variable | Values | Purpose |
|---|---|---|
| `APP_MODE` | `development` \| `production` | Master switch |
| `PROPERTY_DATA_PROVIDER` | `mock` \| `authorized_idx` | Which listing adapter to use |
| `IDX_INTEGRATION_KIND` | `api` \| `widget` | Kind of authorized IDX integration |
| `IDX_AUTHORIZATION_CONFIRMED` | `true` \| unset | Required before `authorized_idx` may start |
| `PUBLIC_ACCESS` | `private` \| `public` | `private` = password gate + `noindex` |
| `SITE_ACCESS_PASSWORD` | secret | Gate for private deployments |
| `LAUNCH_APPROVED` | `true` \| unset | Must be explicitly set for public mode |
| `CRM_PROVIDER` | `local` \| vendor key | CRM adapter |
| `EMAIL_PROVIDER` | `smtp-dev` \| vendor key | Email adapter |
| `DATABASE_URL`, `AUTH_SECRET`, vendor keys | secrets | Never `NEXT_PUBLIC_*` |

Non-secret business and compliance settings (brokerage name and phone, agent name, disclaimer text, attribution rules, cache TTLs, market list) live in a **typed config file plus an admin-editable `SiteSetting` table**. They are validated so that required values cannot be empty in production.

### Deployment guard (prevents accidental public launch)

When the app starts:

- `PUBLIC_ACCESS=public` takes effect only when **all** of the following hold; otherwise the app logs a warning at startup and **stays private** (only an `authorized_idx` misconfiguration refuses to start):
  - `APP_MODE=production`
  - `LAUNCH_APPROVED=true`
  - `PROPERTY_DATA_PROVIDER` is not `mock`
  - Brokerage name, brokerage phone, agent licensed name, and IDX disclaimer text are present
  - No demo listings are reachable through the active provider
- Anything else is forced into private mode: HTTP basic auth (or a password page) on every route, `X-Robots-Tag: noindex, nofollow`, a `Disallow: /` robots.txt, and a visible "PRIVATE PREVIEW" banner.
- `APP_MODE=development` always shows a "Demo data — fictional listings" banner.

> "No rebuild" note: Switching modes changes env vars and requires a **redeploy or restart**, but **no code changes**. Because mode values are never exposed as `NEXT_PUBLIC_*`, the same build works in both modes.

## 5. Domain model (provider-agnostic)

Defined in `src/domain`. Field names are **loosely inspired by** the RESO Data Dictionary for familiarity. Every adapter maps its vendor format into these types, so the UI never sees vendor shapes.

```ts
type ListingRef = { providerKey: string; listingId: string };

interface Listing {
  ref: ListingRef;
  isDemo: boolean;                   // true for mock data; UI must label it
  status: 'active' | 'pending' | 'under_contract' | 'closed' | 'withdrawn' | 'unknown';
  price: number | null;
  address: { line1: string; city: string; state: 'TN'; postalCode: string; county?: string;
             displayAddress: boolean };          // seller may restrict address display
  geo?: { lat: number; lng: number; precision: 'exact' | 'approximate' };
  propertyType: 'single_family' | 'townhome' | 'condo' | 'multi_family' | 'land';
  beds?: number; bathsFull?: number; bathsHalf?: number;
  sqft?: number; lotSizeAcres?: number; yearBuilt?: number;
  hoaFeeMonthly?: number; garageSpaces?: number;
  description?: string; features: string[];
  schools?: { name: string; level: string }[];
  media: { url: string; alt: string; order: number }[];
  attribution: { listingOfficeName?: string; listingAgentName?: string;
                 sourceName: string; sourceLogoUrl?: string; disclaimerKey?: string };
  timestamps: { listedAt?: string; modifiedAt?: string; retrievedAt: string };
  allowedDisplayFields?: string[];   // enforced by provider per IDX rules
}
```

`SearchCriteria` covers: location (city, ZIP, county, market), price range, beds and baths minimums, property types, sqft range, year built, status, keywords, sort, pagination, and optionally map bounds.

## 6. Database schema (outline)

Prisma schema to be written in Phase 1–2. The main tables:

| Model | Purpose |
|---|---|
| `AdminSignInToken`, `AdminSession` | Admin sign-in: hashed one-time link tokens and database sessions (no user table; the admin is identified by an email in `ADMIN_EMAILS`) |
| `Lead` | A person who contacted us: name, email, phone?, source, status (`new`→`contacted`→`qualified`→`active_client`→`closed`/`archived`), assigned agent |
| `Inquiry` | One submission: type (`contact`, `property_info`, `question`, `showing_request`, `consultation`, `alert_request`), `ListingRef?`, criteria JSON, message |
| `ShowingRequest` | Preferred dates and times, listing ref, status |
| `Activity` | Communication history and notes per lead |
| `FollowUpTask` | Due date, assignee, status |
| `AlertSubscriber` | email + hashed manage token + verified-at (no password) |
| `SavedSearch` | user + `SearchCriteria` JSON + alert frequency + `alertsEnabled` |
| `ConsentRecord` | What was consented to, consent text version, timestamp, IP hash, withdrawal time |
| `DataDeletionRequest` | Privacy requests and their completion |
| `CrmOutbox` | Pending CRM sync events, attempts, last error |
| `DemoListing`, `DemoListingMedia` | Fictional listings used **only** by `MockPropertyProvider` |
| `ListingCache` (optional, prod) | Only if the IDX agreement allows caching; TTL comes from config |
| `SiteSetting` | Admin-editable compliance and business settings |
| `AuditLog` | Admin actions, data exports and deletions |

Favorites (browser storage) and saved searches store **references, not copies**, of listing data. That keeps MLS retention rules simple, and when a referenced listing disappears from the feed, the UI shows "no longer available".

## 7. Key flows

**Search:** route handler or server component → validate query with Zod → `listingService.search(criteria)` → `provider.searchProperties()` → normalized `Listing[]` → UI renders cards with `<ListingAttribution/>` and, when `isDemo` is true, a demo label.

**Widget mode:** `provider.capabilities.kind === 'widget'` → search and detail routes render `<IdxWidgetEmbed config=…/>` inside the site layout (header, footer, brokerage ID, lead CTAs). Lead forms, favorites, and the account features keep working where the vendor allows it.

**Lead capture:** form → server action → Zod validation → honeypot, timing, and rate-limit checks → write `Lead`, `Inquiry`, and `ConsentRecord` in one transaction → enqueue `CrmOutbox` → email notification to the agent → confirmation shown to the user. External CRM failure never loses a lead.

**Alerts (later):** a scheduled job runs saved searches with `alertsEnabled`, diffs the results against the last run, and emails matches **only** to users with alert consent. In dev, alert emails go to Mailpit.

## 8. Security

- HTTPS only in production (HSTS). Security headers include CSP, `frame-ancestors`, `Referrer-Policy`, and `Permissions-Policy`. The CSP is relaxed only for the IDX widget's documented origins.
- Secrets live only in server env. A lint and CI check rejects `NEXT_PUBLIC_` variables matching secret patterns.
- Zod validation on every input. Prisma parameterized queries. React escaping by default; no `dangerouslySetInnerHTML` for listing or lead content.
- The admin session cookie (`punya_admin`) is `HttpOnly`, `SameSite=Lax`, scoped to `/admin`, and `Secure` in production. Opening a sign-in link never signs anyone in; a button POSTs it. CSRF protection comes from server actions.
- `/admin/**` pages and admin actions call `requireAdmin()` on the server, which re-checks the session and that the email is still in `ADMIN_EMAILS`, never just in the UI.
- Rate limits on all forms and auth endpoints.
- Personal data minimization. Lead PII is never logged. Admin data export and deletion are recorded in the audit log.
- Dependency auditing in CI.

## 9. Testing strategy

- **Provider contract tests:** one suite every `PropertyDataProvider` must pass, covering filtering semantics, pagination, ID lookup, status handling, and attribution presence.
- **Unit tests:** config guard, validation schemas, spam and rate-limit logic, CRM outbox.
- **Component tests:** compliance components always render the required elements.
- **E2E (Playwright):** search → detail → inquiry; showing request; sign in → favorite → saved search; admin lead workflow; private-mode gate.
- **Compliance smoke test:** every public page renders brokerage identification and, where listings appear, the IDX disclaimer.
