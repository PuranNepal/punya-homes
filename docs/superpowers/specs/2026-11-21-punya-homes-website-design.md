# Punya Homes Website — Design

> Date: 2026-11-21 · Status: **Approved by owner 2026-11-21**
> Combines the owner's website spec, saved as [owner-website-spec-2026-11-21.md](owner-website-spec-2026-11-21.md), with the Phase 0 planning docs (PROJECT_CONTEXT, ARCHITECTURE, IDX_INTEGRATION, IMPLEMENTATION_PLAN, COMPLIANCE_CHECKLIST). Where they conflict, **this document wins**. The Phase 0 docs are updated to match as the first task of the build.
>
> **Coverage rule:** every requirement in the owner's spec is in scope unless this document explicitly changes it. Deliberate changes: buyer accounts are replaced by §5.8; IDX credentials are shown as status, not editable (§5.9); consent and privacy-notice wording stays as versioned constants in code, not admin-editable, until broker review (§5.9); the data layer moves to Phases 1–2 (§5.14); registration and login tests become manage-link and admin-login tests (§5.13). Wherever this document is silent, follow the owner's spec. Its exact copy (headlines, button labels, confirmation text) is used as written.

## 1. Intent

Punya Nepal, REALTOR® with Realty ONE Group Music City, needs a branded, premium-feeling buyer website ("Punya Homes", a working name pending broker approval) for Middle Tennessee. It should turn visitors into buyer clients: buyers search homes, look at details, and contact Punya with as little friction as possible. It is built privately with fictional listings now, then switched to an authorized Realtracs IDX provider through configuration after broker approval and IDX authorization.

**Success for the development version:** the owner can click through a polished, working private site (search, details, showing requests, saved homes, alerts, calculator, admin) on phone and desktop. Leads land in Punya's dashboard and email. The site is ready to accept a real IDX provider without UI rework.

## 2. Goals, non-goals, anti-goals

**Goals**
- Search experience comparable in usability to leading real estate sites, with its own visual identity.
- Lowest-friction lead capture: name plus email and/or phone plus a message, with no account.
- Plug-and-play listing data: mock now, authorized IDX later (API or widget).
- Brokerage identification and disclaimers driven by configuration and shown everywhere required.
- Mobile-first.

**Non-goals (this build)**
- Buyer accounts with passwords, buyer sign-in, phone or SMS login.
- External CRM integration (an interface only; local CRM is used).
- Seller tools, valuations, testimonials, statistics.
- Public deployment.

**Anti-goals (failure even if it "works")**
- Fictional listings that could be mistaken for real MLS data, anywhere, including search engines.
- Anything implying Punya Homes is a brokerage, or that Punya is the listing agent when the data doesn't say so.
- Invented phone numbers, emails, addresses, credentials, achievements, or reviews.
- UI code that reads sample data directly, which would turn the IDX swap into a rewrite.
- Secrets (IDX, CRM, email keys) stored in the database, admin forms, or client code.

## 3. Constraints

All rules in [CLAUDE.md](../../../CLAUDE.md) apply. Key ones: no public deploy without explicit approval; no unauthorized MLS data or scraping; no fabricated third-party APIs; no paid services without approval; no SMS; no unlicensed images; compliance is "pending verification", never claimed.

Local environment: Windows, Node 24, pnpm, Docker. PostgreSQL runs in Docker.

## 4. Approaches considered

### 4.1 Combining the owner's spec with the Phase 0 architecture

| Option | Trade-off | Decision |
|---|---|---|
| Owner spec only | Complete product and UX, but builds the listing-data interface last (Phase 7), so pages get wired to sample data and must be reworked | Rejected |
| Phase 0 docs only | Sound plumbing, but thin on pages, design, content, and the calculator | Rejected |
| **Merge** | Owner's pages, design, statuses, and phase order; Phase 0's data layer, mode guard, outbox, and compliance config, with the data layer moved early | **Chosen** (owner agreed) |

### 4.2 Buyer access

| Option | Trade-off | Decision |
|---|---|---|
| **A. No buyer accounts.** Favorites on the device; saved searches and alerts via email with secure manage links | Lowest friction; favorites don't sync across devices; no buyer-facing "past inquiries" page | **Chosen** (owner agreed) |
| B. A + optional email-link sign-in | Cross-device favorites; more to build | Deferred. Can be added later without rework |
| C. Email-only accounts, no verification | Anyone could view others' saved data | Rejected (insecure) |
| Email + password accounts | Friction, password storage, and reset work | Rejected by owner |
| Phone login | Needs a paid SMS provider and texting consent | Rejected |

## 5. Design

### 5.1 Stack (from ARCHITECTURE.md, unchanged)
Next.js (App Router, current stable) · React · TypeScript strict · Tailwind CSS · PostgreSQL + Prisma · Zod · in-house emailed sign-in links (**admin only**; replaces Auth.js, see §5.9) · Vitest + Testing Library · Playwright · Docker Compose (Postgres + Mailpit).

### 5.2 Modes and configuration

Server-side only, validated with Zod at startup. Never `NEXT_PUBLIC_*`.

| Setting | Values | Notes |
|---|---|---|
| `APP_MODE` | `development` \| `production` | |
| `PROPERTY_DATA_PROVIDER` | `mock` \| `authorized_idx` | Owner's naming |
| `IDX_INTEGRATION_KIND` | `api` \| `widget` | Used only with `authorized_idx` |
| `MOCK_WIDGET_MODE` | `true` \| unset | Mock simulates a widget vendor so that layout path gets tested |
| `IDX_AUTHORIZATION_CONFIRMED` | `true` \| unset | Must be set by a person after approvals |
| `PUBLIC_ACCESS` | `private` \| `public` | |
| `SITE_ACCESS_PASSWORD` | secret | Gate for private deployments |
| `LAUNCH_APPROVED` | `true` \| unset | |
| `ADMIN_EMAILS` | comma-separated list | Only these emails can sign in to `/admin` |
| `AGENT_NOTIFICATION_EMAIL` | email | Where lead notifications go; if unset, leads go to the dashboard only |
| `DATABASE_URL`, `AUTH_SECRET`, `TOKEN_SIGNING_SECRET`, `SMTP_*`, `IDX_*` credentials | secrets | |

**`authorized_idx` stays disabled** (the app refuses to start with it) unless `IDX_AUTHORIZATION_CONFIRMED=true`, the required `IDX_*` credentials are present, and the adapter is implemented (the skeleton throws `NotImplemented`, which fails a startup self-check).

**Public mode** requires `APP_MODE=production` + `LAUNCH_APPROVED=true` + `authorized_idx` + the required compliance settings (brokerage name, brokerage phone, agent licensed name, IDX disclaimer) to be non-empty. Otherwise every route sits behind the password gate, sends `X-Robots-Tag: noindex, nofollow`, serves a `Disallow: /` robots.txt, and shows a "PRIVATE PREVIEW" banner. Development always shows a "Demo data — fictional listings" banner.

Because compliance settings are admin-editable (§5.9), the public-mode check runs at startup **and** on each request, using cached settings. If a required value becomes empty, the site falls back to private.

### 5.3 Listing data layer (built in Phase 1–2, not Phase 7)

As in IDX_INTEGRATION.md: a `PropertyDataProvider` interface with `searchProperties`, `getPropertyById`, `getFeaturedProperties`, `getPropertyImages`, `getListingStatus`, `getAvailableFilters`, an optional `getWidgetConfig`, and capability flags. The factory picks the implementation from config. A **listing service** wraps the provider to apply field restrictions, attribution, opt-out handling, and cache rules. UI components import only `src/domain` types and call the listing service, never a provider and never seed files.

**Filters are capability-driven.** `getAvailableFilters()` returns which filters and options the provider supports, and the search UI renders only those. The mock supports everything below. A future provider may not, and unsupported filters then simply don't appear.

Domain `Listing` (from ARCHITECTURE.md §5), extended for the owner's spec: `neighborhood`, `newConstruction`, `garageSpaces`, `hoaFeeMonthly`, `lotSizeAcres`, `daysOnMarket` (derived from `listedAt`), `interiorFeatures`, `exteriorFeatures`, `parking`, `heatingCooling`, `taxAnnual`, `schools`, `mlsId`, `attribution`, `isDemo`. All detail fields are optional, and the UI omits a section when its data is missing. Nothing is filled in with made-up values.

### 5.4 Demo data

- **120 fictional listings**, generated by a deterministic seed script (fixed random seed) into `DemoListing` tables.
- Spread across all 17 target markets. The 8 featured homepage markets (Nashville, Antioch, Smyrna, La Vergne, Murfreesboro, Franklin, Brentwood, Mount Juliet) get about 70% of the listings. Every market has at least 3.
- Varied price, beds, baths, type (single-family, townhome, condo, multifamily, land), square footage, lot size, year, status, HOA, garage, new construction, and days on market. The spread is designed so every filter and combination returns results, plus at least one combination returns nothing.
- Real city and ZIP; fictional street and subdivision names; approximate coordinates within each city.
- `mlsId` is `DEMO-0001`… Attribution reads "Demo listing — fictional, not an MLS record."
- Images: locally generated illustrative placeholders, varied by property type and color, with an "Illustration" watermark. No photos.
- **Can't pass as live data:** `isDemo` is part of the domain type; `<ListingCard/>` and the detail page always show a DEMO badge when `isDemo` is true; demo listings are excluded from the sitemap and structured data; the production guard refuses `mock`; tests assert all of this.

### 5.5 Pages

| Route | Content |
|---|---|
| `/` | Header; hero with headline "Your Next Home Starts Here" and supporting text "Explore homes for sale throughout Middle Tennessee and get personalized assistance from Punya Nepal."; tagline "Find Your Perfect Home in Middle Tennessee"; quick search (location, price range, beds, baths, Search) plus a "Contact Punya" button; Popular Locations (8 cards: Nashville, Antioch, Smyrna, La Vergne, Murfreesboro, Franklin, Brentwood, Mount Juliet → `/search?city=…`); Featured Properties grid (card: image, price, address, beds, baths, sqft, type, status, favorite, View Details); "Why work with Punya?" with 5 points (Personalized buyer assistance, Local market knowledge, Property search support, Showing coordination, Guidance through the buying process) and no claims; Buyer Consultation section with a "Schedule a Buyer Consultation" button; footer |
| `/search` | Filters, results, list/map toggle, sort, pagination (§5.6) |
| `/homes/[slug]-[id]` | Details page (§5.7) |
| `/homes-for-sale/[city]` | Market landing page: intro placeholder + prefiltered results |
| `/buy` | "Buy a Home": a guide to the buying steps with placeholder copy flagged for owner and broker review; consultation call to action |
| `/mortgage-calculator` | §5.10 |
| `/about` | Name, REALTOR®, brokerage; portrait slot; sections for introduction, service areas, buyer representation, homebuying help, contact, all with placeholder text clearly marked |
| `/contact` | Contact form, tap-to-call and email links (from settings; hidden if not set), consultation request, service areas, privacy and consent notice |
| `/saved` | Saved homes (§5.8) |
| `/alerts/manage/[token]` and `/alerts/manage` | §5.8 |
| `/privacy`, `/terms`, `/fair-housing`, `/accessibility` | Placeholder legal text marked "Requires broker/legal review" |
| `/admin/**` | §5.9 |

**Header:** a small top bar with the brokerage identification line (agent name, REALTOR®, brokerage name, brokerage phone), then the "PUNYA HOMES" wordmark, the nav (Home `/`, Search Homes `/search`, Buy a Home `/buy`, Mortgage Calculator `/mortgage-calculator`, About Punya `/about`, Contact `/contact`), a saved-homes heart with a count, and a "Find Your Home" button. On mobile, the nav collapses to a menu and the brokerage line stays visible.

**Footer:** agent name, brokerage name and phone, contact info, privacy, terms, fair housing (with the Equal Housing Opportunity statement), accessibility, and the IDX disclaimer and attribution when listings are on the page.

**Placeholders:** any contact value not yet supplied renders as nothing to the public (the link or button is hidden). In development it shows a visible "[TO CONFIRM: brokerage phone]" marker. A "Call Punya" button appears only when the agent phone is set.

### 5.6 Search

- **Filters:** location (one search box matching city, ZIP, address, or neighborhood, with typeahead from `getAvailableFilters`), min/max price, beds (Any, 1+…5+), baths (Any, 1+…4+), property type (multi-select), plus "More filters": sqft min/max, lot size min, year built min/max, garage (any/1+/2+/3+), new construction, max HOA fee, status, max days on market.
- **Results:** count, sort (Newest, Lowest price, Highest price, Largest sqft), pagination (24 per page), list/map toggle. On mobile, filters open in a full-screen sheet with "Show N homes". Empty state with a "clear filters" suggestion. Error state with retry.
- **URL is the state:** every filter, sort, page, and view lives in the query string (`/search?city=franklin&minPrice=400000&beds=3&view=map`). Shareable and back-button safe. The server renders the first results; changing a filter updates the URL and results without a full reload.
- **Map:** MapLibre GL behind a `MapProvider` interface. Dev uses OpenStreetMap raster tiles with attribution, at low volume, following the OSM tile usage policy. **A production tile provider is decision D2 and must be chosen before launch.** Pins show price and open a mini card.

### 5.7 Property details

- Gallery: swipeable on mobile, full-screen viewer, keyboard navigable.
- Facts: price, address, city/ZIP, beds, baths, sqft, lot, year, type, status. Then sections when data exists: description, interior, exterior, parking, heating/cooling, HOA, taxes, schools, attribution ("Listing courtesy of …" from data), MLS ID, last updated.
- **"Interested in This Home?" panel**, with supporting text "Contact Punya Nepal for more information or to request a private showing." Buttons: Schedule a Showing, Ask a Question, Call Punya (if a phone is set), Send a Message. Sticky sidebar on desktop; sticky bottom bar on mobile. The wording always means "contact Punya, your buyer's agent". It says "listing agent" only if the data confirms Punya is.
- "Estimate payment" link → calculator prefilled with the price.
- Similar homes: up to 6 from the same city or nearby markets, within ±20% of the price, same type preferred, beds ±1, excluding this listing.

### 5.8 Lead capture and buyer features (no accounts)

**Forms:** Contact, Schedule a Showing, Ask a Question, Request Info, Buyer Consultation, Save Search / Alerts.

**Schedule a Showing fields:** property address and property identifier (both prefilled and read-only when opened from a listing; stored as a `ListingRef` plus an address snapshot), buyer name, email, phone, preferred showing date (today or later), preferred time (Morning, Afternoon, Evening, or a specific time), additional message. Name is required, plus email or phone; date is required. **Buyer Consultation** may also ask for preferred location, price range, beds and baths (all optional).

Shared rules:
- Name required; email or phone required (at least one); a message where relevant.
- Zod validation on the client and server; honeypot field; minimum fill time; rate limit per IP and per email.
- Consent: a plain notice of how the info is used, with a link to the privacy policy. A separate, unchecked, optional box for marketing emails. Each submission stores a `ConsentRecord` with the consent-text version.
- On submit: one transaction saves the `Lead` (deduplicated by normalized email, then phone) + `Inquiry` (+ `ShowingRequest`), then an outbox event for the CRM and a notification email to `AGENT_NOTIFICATION_EMAIL` if set. A failed email never loses the lead.
- The showing confirmation is the owner's exact text: "Your showing request has been received. Punya will contact you to confirm availability." There is no promise of access or a time slot.
- No auto-reply marketing. A confirmation email to the visitor is sent only if they gave an email address, and it is transactional only.

**Saved homes (favorites):** the heart button stores `ListingRef`s in browser storage, and the header shows a count. `/saved` lists them by fetching current data from the listing service; listings that are no longer available show as unavailable. A "Send these to Punya" form creates an inquiry with the saved listing refs. Saved homes stay on that device.

**Saved searches and alerts:**
1. "Save this search" on `/search` captures the current criteria + name + email (required here) + frequency (instant, daily, or weekly) + an alert-consent checkbox (required for this service).
2. This creates a lead and inquiry right away so Punya sees it. Alerts start **only after the buyer clicks the confirmation link** in a verification email. This stops anyone from signing someone else up.
3. Each subscriber has a manage token: random, stored as a hash, and revocable. Every alert email includes its `/alerts/manage/[token]` link plus a one-click unsubscribe (List-Unsubscribe header).
4. The manage page shows saved searches (rename, change frequency, pause, delete), lets the buyer unsubscribe from everything, and offers "Delete my information" (creates a `DataDeletionRequest` for the admin).
5. `/alerts/manage` (no token): enter an email to receive a fresh manage link. The response is the same whether or not the email exists.
6. The alert job runs saved searches, compares results with the last run, and emails new matches. In dev it is triggered from the admin dashboard or a script and sends to Mailpit only. Production scheduling depends on the host (D1).

**Owner's "Buyer accounts" section, mapped:** saving favorites → device storage; saving searches → the email flow above; reviewing previous inquiries → kept in Punya's dashboard, not buyer-facing; updating information and notification preferences → the manage page.

### 5.9 Admin dashboard

- Sign-in: an emailed one-time link restricted to `ADMIN_EMAILS`, built in-house instead of Auth.js (**owner decision, 2026-12-27**: Auth.js 5 is still beta and its Prisma adapter does not support Prisma 7). Only a hash of the link token is stored; it is single use and expires in 15 minutes. Opening the link shows a button, and the button signs in. Sessions are database-backed (12 hours) in an `HttpOnly` cookie. In dev the link is written to `.dev-mail` and shown at `/dev/mail`. Every `/admin` page and admin action calls `requireAdmin()` on the server. Includes sign-out.
- **Leads:** searchable and filterable table (status, source/type, city, date, has showing); owner's statuses (New, Contacted, Qualified, Showing Requested, Actively Searching, Under Contract, Closed, Inactive). Lead detail shows contact info, all inquiries, property of interest (linked), saved searches, consent records, notes and activity timeline, follow-up tasks, and status changes.
- **Showing requests:** list with requested date and time; statuses Requested, Contacted, Scheduled, Completed, Cancelled, Declined; follow-up notes.
- **Website settings** (stored in `SiteSetting`, audit-logged): agent display name, agent licensed name, brokerage name, brokerage phone, agent phone and email, service areas, homepage text (hero, Why Punya, consultation copy), featured locations, disclaimers (IDX, fair housing). **Deliberate change:** consent and privacy-notice wording and its version are not admin-editable; they stay as versioned constants in code until broker review. **IDX provider configuration** is a read-only status panel showing the provider, kind, whether authorization is confirmed, and which credentials are present (yes/no), never their values. Credentials stay in server env. Editing compliance fields shows a "broker approval required" note.
- **Data requests:** list of deletion requests with "complete" (anonymizes the lead, deletes saved searches, keeps an audit entry).
- **Dev tools** (dev only): run the alert job, reseed demo data.

### 5.10 Mortgage calculator

Inputs: home price, down payment ($ or %), interest rate, term (15/20/30 years, or custom), property tax (annual $ or %), homeowners insurance (annual $), HOA (monthly $), mortgage insurance (monthly $, or annual % of the loan; suggested only when the down payment is under 20%). Outputs: principal and interest (standard amortization), monthly tax, insurance, HOA, mortgage insurance, total, plus a simple breakdown bar. Every number is labeled "Estimated". The disclaimer reads: estimates only, not a loan offer, pre-approval, or financing commitment; consult a licensed lender. The default rate is a neutral placeholder the user edits, never presented as a current market rate. The calculation is a pure, unit-tested function.

### 5.11 Design system

- **Palette:** white and very light warm-gray backgrounds; deep navy primary (buttons, header); subtle gold accent (focus rings, highlights, small details, never body text on white unless contrast passes); charcoal text. All pairs checked against WCAG 2.2 AA.
- **Type:** an elegant serif for headings and a clean sans-serif for UI and body, both self-hosted via `next/font`.
- **Components:** Button (primary, secondary, ghost, gold), Input, Select, RangeInput, Chip/FilterPill, Card, ListingCard, Badge (status, DEMO), Modal/Sheet, Tabs, Gallery, Map, Toast, FormField with errors, and EmptyState. Rounded corners, soft shadows, generous spacing.
- Visible focus states, full keyboard support, a skip link, `prefers-reduced-motion` respected, and minimum 44px tap targets.
- No competitor logos, layouts, or assets copied.

### 5.12 SEO and performance

Per-page titles and descriptions, clean URLs, `next/image` responsive images, server-rendered search and details, minimal client JS outside search and the map. A sitemap and `RealEstateListing`/`Person` structured data are produced **only** in public mode and never for `isDemo` listings. In production, indexing and caching follow the IDX config (`idx.*` rules in IDX_INTEGRATION.md).

### 5.13 Testing

- **Unit:** config and mode guards, filter logic, mortgage math, validation schemas, spam and rate limiting, lead dedupe, token handling, outbox.
- **Provider contract suite:** run against the mock (and later the IDX adapter).
- **Component:** compliance components, ListingCard DEMO badge, conditional detail sections, capability-driven filters.
- **E2E (Playwright, phone, tablet, and desktop projects):** home → search → filters → URL sync → detail; filter combinations including empty results; error state (mock failure injection); save homes; save search → verification email → manage link → unsubscribe; showing request and contact forms → lead stored → admin sees it; admin sign-in and sign-out; non-admin blocked; private gate and noindex; "no demo listing without a DEMO badge"; "production config refuses mock".

### 5.14 Phases (owner's order; data layer moved earlier)

Each phase ends with: run the app, check for errors, run tests, report what's done and what's left. Owner approval before the next phase.

1. **Setup, design system, navigation, homepage.** Scaffold, Docker, config and mode guard, private gate, design tokens and components, header and footer with compliance components, homepage. **Includes the provider interface plus a minimal mock**, so Featured Properties already goes through the listing service. Also reconcile the Phase 0 docs with this design.
2. **Mock property database and search.** 120-listing seed, full mock provider, contract tests, search page, filters, URL sync, sort, pagination, map/list, market pages.
3. **Property details and inquiry forms.** Details page, contact panel, similar homes, all forms, lead storage, local CRM and outbox, notification emails.
4. **Saved homes and saved searches.** Favorites, `/saved`, save search, verification, alert job, manage pages, deletion request.
5. **Mortgage calculator and agent profile.** Calculator, About, Buy a Home, Contact page, legal placeholder pages.
6. **Admin dashboard.** Admin sign-in, leads, showings, settings, data requests, dev tools.
7. **IDX readiness.** `authorized_idx` skeletons (API and widget), mock widget mode, capability-driven UI checks, activation guide (`docs/IDX_ACTIVATION.md`).
8. **Testing, security review, private staging.** Full test pass, headers and CSP, dependency audit, a11y pass, `docs/SETUP.md`, `docs/DEPLOYMENT.md`, launch checklist. Staging only after the host is approved (D1).
9. **Production integration and launch.** Only after the approvals in COMPLIANCE_CHECKLIST.md.

## 6. Left to the builder

Exact package versions; font choice within the serif + sans direction; exact color values (meeting contrast); placeholder illustration style; rate-limit thresholds; page copy placeholders (always marked); component internals; the similar-homes scoring details within §5.7; the dev seed's random seed and distribution, as long as every filter is meaningfully testable.

## 7. Demo hosting (owner request, 2026-11-21)

The owner wants the code on their personal GitHub and a link to send to a family member as a demo.
- **Code:** a **private** GitHub repository under the owner's account. The owner creates it, or approves creating it, before anything is pushed.
- **Live demo link:** GitHub alone can't run this site. GitHub Pages serves only static files, so there would be no forms, database or admin. The demo runs on a free-tier host connected to the GitHub repo (leaning toward Vercel + Neon Postgres, both free tiers; final choice is D1). The owner creates those accounts.
- **Demo settings:** `APP_MODE=development`, `PROPERTY_DATA_PROVIDER=mock`, `PUBLIC_ACCESS=private` (password gate, noindex, DEMO and PRIVATE PREVIEW banners). Share the link and password only with family. Wider sharing waits for broker approval, because the site shows the brokerage name.
- **Timing:** this is Phase 8's private staging. It can move earlier, after any phase, if the owner wants to show progress. Nothing is deployed without the owner's explicit go-ahead at that moment.

## 8. Open items owned by the owner or broker (none block development)

Brokerage registered phone (D10), agent phone and email, brand approval (D9), production map provider (D2), email provider (D3), hosting (D1), IDX vendor (D5), CRM (D6), domain (D8), languages (D12), portrait and bio (D13), showing-request wording on buyer agreements (D14). All appear as placeholders until supplied.
