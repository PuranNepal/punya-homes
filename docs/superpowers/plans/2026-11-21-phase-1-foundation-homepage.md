# Phase 1: Foundation, Design System, Navigation, Homepage — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A locally running, private-by-default Next.js site with the Punya Homes design system, header, footer, compliance components, and a complete homepage. Featured properties come from the mock provider through the listing service.

**Architecture:** One Next.js App Router app at the repo root (`src/`). Pure, unit-tested server modules for env parsing, site settings, access decisions, and listing data. Thin route and proxy files call them. Phase 1 has no database: settings come from typed defaults, and listings come from a deterministic in-memory generator. Phase 2 persists the same generator output to Postgres behind the same `PropertyDataProvider` interface.

**Tech Stack:** Next.js (latest stable via `create-next-app`), React, TypeScript strict, Tailwind CSS v4, Zod, Vitest + @testing-library/react + jsdom, Playwright, pnpm.

**Spec:** [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](../specs/2026-11-21-punya-homes-website-design.md) (wins on conflicts). Copy source: [owner-website-spec-2026-11-21.md](../specs/owner-website-spec-2026-11-21.md). Rules: [CLAUDE.md](../../../CLAUDE.md).

**Later phases:** each gets its own plan file, written after the owner approves the previous phase.

## Global Constraints

- Package manager: `pnpm`. Platform: Windows (commands must work in Git Bash and PowerShell).
- TypeScript `strict: true`; no `any` in `src/domain` or `src/server`.
- No `NEXT_PUBLIC_*` variable may hold mode, provider, or secret values.
- Server-only modules start with `import 'server-only'` (except pure modules imported by tests and the proxy; see each task).
- Never invent contact data: `brokeragePhone`, `agentPhone`, and `agentEmail` default to `null`.
- Exact copy (verbatim): brand `PUNYA HOMES`; tagline `Find Your Perfect Home in Middle Tennessee`; hero headline `Your Next Home Starts Here`; hero text `Explore homes for sale throughout Middle Tennessee and get personalized assistance from Punya Nepal.`; buttons `Find Your Home`, `Contact Punya`, `Schedule a Buyer Consultation`, `View Details`.
- Nav (in order): Home `/`, Search Homes `/search`, Buy a Home `/buy`, Mortgage Calculator `/mortgage-calculator`, About Punya `/about`, Contact `/contact`.
- Featured markets (in order): Nashville, Antioch, Smyrna, La Vergne, Murfreesboro, Franklin, Brentwood, Mount Juliet.
- Demo listings: `isDemo: true`, `mlsId` format `DEMO-0001`, attribution source `Demo listing — fictional, not an MLS record.`, images labeled `Illustration`.
- Env booleans accept only the exact string `true`. Empty or unset means false. Any other value is a validation error.
- No dependency that needs a paid account. No network calls at runtime except `next/font` at build time.
- Commit after each task, ending messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Deployed demo without a password.** `APP_MODE=development` on a non-localhost host with `SITE_ACCESS_PASSWORD` unset must respond 503 ("misconfigured"), never serve the site. Test in Task 5.
2. **Typos in launch flags.** `LAUNCH_APPROVED=TRUE` or `=yes` must fail loudly at startup, not silently become false or true. Test in Task 2.
3. **Listings with missing data.** A listing with `price: null`, no sqft, or land with no beds or baths must render without "0", "NaN", "null", or invented values. Test in Task 8.
4. **Empty quick-search fields.** Submitting the hero search with empty fields must produce `/search` with no empty params (`?city=&beds=` is wrong). Test in Task 9.
5. **Demo data under production config.** With `APP_MODE=production`, the listing service returns no `isDemo` listings and the demo image route returns 404. Tests in Tasks 6 and 7.

## File Structure

```
src/
  app/
    layout.tsx                      # html/body, fonts, banners, Header, Footer
    page.tsx                        # homepage (composes home/* sections)
    globals.css                     # Tailwind import + @theme tokens
    robots.ts                       # private → Disallow: /
    search/page.tsx, buy/page.tsx, mortgage-calculator/page.tsx, about/page.tsx,
    contact/page.tsx, privacy/page.tsx, terms/page.tsx, fair-housing/page.tsx,
    accessibility/page.tsx          # stubs via <ComingSoon/> (filled in later phases)
    demo-images/[file]/route.ts     # SVG illustrations for demo listings
  proxy.ts  (or middleware.ts)      # private gate + X-Robots-Tag (thin; calls decideAccess)
  instrumentation.ts                # register(): assertStartupConfig
  config/
    site-defaults.ts                # default SiteSettings (no invented contact data)
    markets.ts                      # 17 markets
  domain/
    listing.ts                      # Listing, ListingRef, ListingMedia, enums
    search.ts                       # SearchCriteria, SearchResult, FilterOptions, SortOption
    format.ts                       # formatPrice, formatBeds… (pure)
  server/
    config/env.ts                   # parseEnv, getEnv
    config/access.ts                # resolveAccess, assertStartupConfig, decideAccess
    settings/site-settings.ts       # getSiteSettings, missingPublicSettings
    listings/provider.ts            # PropertyDataProvider, capabilities, errors
    listings/factory.ts             # getPropertyDataProvider
    listings/listing-service.ts     # createListingService
    listings/mock/rng.ts            # mulberry32
    listings/mock/generate.ts       # generateDemoListings
    listings/mock/illustration.ts   # renderDemoIllustration
    listings/mock/mock-provider.ts  # MockPropertyProvider
  components/
    ui/                             # Button, Badge, Card, Container, Input, Select, SectionHeading
    compliance/                     # BrokerageIdentification, DemoDataBanner, PrivatePreviewBanner,
                                    # ToConfirm, EqualHousingStatement
    layout/                         # Header, MobileMenu, Footer, ComingSoon
    listings/                       # ListingCard, ListingImage
    home/                           # Hero, QuickSearchForm, PopularLocations, FeaturedProperties,
                                    # WhyPunya, BuyerConsultation
tests/
  unit/ …mirrors src… *.test.ts(x)
  e2e/home.spec.ts
```

---

### Task 1: Scaffold the app and tooling

**Files:**
- Create: the Next.js scaffold at the repo root, `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `.env.example`, `.prettierrc`, `tests/unit/smoke.test.ts`
- Modify: `package.json` scripts, `tsconfig.json`, `.gitignore`

**Interfaces:**
- Produces: scripts `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm typecheck` (`tsc --noEmit`), `pnpm test` (`vitest run`), `pnpm test:e2e` (`playwright test`); path alias `@/*` → `src/*`.

- [ ] **Step 1: Scaffold** into a temp dir and move the files into the repo root, because the root already has docs: `pnpm create next-app@latest punya-tmp --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-pnpm --no-turbopack`. Then move everything except `.git` into the root. Keep the existing `*.md` docs. Record the installed Next major version; it decides proxy vs. middleware in Task 5.
- [ ] **Step 2: Add dev deps:** `pnpm add zod server-only` and `pnpm add -D vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @playwright/test prettier`. Then `pnpm exec playwright install chromium webkit`.
- [ ] **Step 3: Configure Vitest** (`environment: 'jsdom'`, `setupFiles: ['vitest.setup.ts']` importing `@testing-library/jest-dom/vitest`, alias `@` → `src`, `include: ['tests/unit/**/*.test.{ts,tsx}']`). Alias `server-only` to an empty module in tests. Configure Playwright with projects `desktop` (Desktop Chrome), `phone` (iPhone 13, WebKit), `tablet` (iPad gen 7, WebKit); `webServer: { command: 'pnpm dev', url: 'http://localhost:3000' }`; `testDir: 'tests/e2e'`.
- [ ] **Step 4: Write `tests/unit/smoke.test.ts`:** `expect(1 + 1).toBe(2)`. Run `pnpm test`. Expected: 1 passed.
- [ ] **Step 5: `.env.example`** with every Phase 1 variable from Task 2, commented, with no values for secrets. `.gitignore` covers `.env*` except `.env.example`, plus `playwright-report/` and `test-results/`.
- [ ] **Step 6: Verify:** `pnpm lint && pnpm typecheck && pnpm build`. Expected: all succeed.
- [ ] **Step 7: Commit** `chore: scaffold Next.js app with test tooling`.

### Task 2: Environment parsing

**Files:**
- Create: `src/server/config/env.ts`
- Test: `tests/unit/server/config/env.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type AppEnv = {
    APP_MODE: 'development' | 'production';            // default 'development'
    PROPERTY_DATA_PROVIDER: 'mock' | 'authorized_idx';  // default 'mock'
    IDX_INTEGRATION_KIND: 'api' | 'widget' | undefined;
    MOCK_WIDGET_MODE: boolean;
    IDX_AUTHORIZATION_CONFIRMED: boolean;
    PUBLIC_ACCESS: 'private' | 'public';                // default 'private'
    SITE_ACCESS_PASSWORD: string | undefined;           // min length 8 when set
    LAUNCH_APPROVED: boolean;
  };
  function parseEnv(raw: Record<string, string | undefined>): AppEnv; // throws EnvError listing every bad key
  function getEnv(): AppEnv;  // parseEnv(process.env), cached
  class EnvError extends Error { issues: string[] }
  function __resetEnvCacheForTests(): void;  // clears the getEnv cache
  ```
  This is a pure module (no `server-only`) so the proxy and tests can import it. Never import it from a client component.

- [ ] **Step 1: Write failing tests:**
  - `parseEnv({})` equals the defaults above (all booleans false).
  - `parseEnv({ LAUNCH_APPROVED: 'true' }).LAUNCH_APPROVED === true`; `'' → false`.
  - `parseEnv({ LAUNCH_APPROVED: 'TRUE' })` throws `EnvError` whose `issues` mention `LAUNCH_APPROVED`; same for `'yes'` and `'1'`.
  - `parseEnv({ APP_MODE: 'prod' })` throws mentioning `APP_MODE`.
  - `parseEnv({ SITE_ACCESS_PASSWORD: 'short' })` throws mentioning `SITE_ACCESS_PASSWORD`.
  - Two bad keys yield two entries in `issues`.
- [ ] **Step 2:** `pnpm test tests/unit/server/config/env.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** with a Zod object. Booleans use `z.enum(['true']).optional()` plus `''` mapped to undefined, then transformed to boolean.
- [ ] **Step 4:** Re-run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(config): strict env parsing`.

### Task 3: Markets and site settings

**Files:**
- Create: `src/config/markets.ts`, `src/config/site-defaults.ts`, `src/server/settings/site-settings.ts`
- Test: `tests/unit/server/settings/site-settings.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type Market = { slug: string; name: string; county: string; zipCodes: string[];
                  center: { lat: number; lng: number }; featured: boolean; featuredOrder?: number };
  const MARKETS: Market[];
  type SiteSettings = {
    brandName: 'PUNYA HOMES' | string; tagline: string;
    agentDisplayName: string; agentLicensedName: string; agentTitle: string;
    brokerageName: string; brokeragePhone: string | null;
    agentPhone: string | null; agentEmail: string | null;
    idxDisclaimerText: string | null; fairHousingStatement: string;
    heroImageUrl: string | null;
    home: { heroHeadline: string; heroSubtext: string; whyPunyaIntro: string | null; consultationText: string };
    markets: Market[];
  };
  const SITE_DEFAULTS: SiteSettings;
  function getSiteSettings(): Promise<SiteSettings>;   // Phase 1: returns SITE_DEFAULTS; Phase 6 adds DB overrides
  type RequiredPublicSetting = 'brokerageName' | 'brokeragePhone' | 'agentLicensedName' | 'idxDisclaimerText';
  function missingPublicSettings(s: SiteSettings): RequiredPublicSetting[];  // blank or whitespace counts as missing
  ```
- Values: `agentDisplayName` and `agentLicensedName` are `Punya Nepal`; `agentTitle` is `REALTOR®`; `brokerageName` is `Realty ONE Group Music City`; phones, email, `idxDisclaimerText`, `heroImageUrl`, and `whyPunyaIntro` are `null`. `fairHousingStatement` is a neutral Equal Housing Opportunity statement marked in a code comment `// requires broker/legal review`. The 17 markets with counties, ZIPs, and centers come from the table below. Featured markets use the Global Constraints order.

| Market | County | ZIPs | Center |
|---|---|---|---|
| Nashville | Davidson | 37203, 37206, 37208, 37209, 37212 | 36.162, -86.781 |
| Antioch | Davidson | 37013 | 36.060, -86.672 |
| Smyrna | Rutherford | 37167 | 35.983, -86.519 |
| La Vergne | Rutherford | 37086 | 36.015, -86.582 |
| Murfreesboro | Rutherford | 37127, 37128, 37129, 37130 | 35.846, -86.390 |
| Franklin | Williamson | 37064, 37067, 37069 | 35.925, -86.869 |
| Brentwood | Williamson | 37027 | 36.033, -86.783 |
| Mount Juliet | Wilson | 37122 | 36.200, -86.519 |
| Bellevue | Davidson | 37221 | 36.076, -86.930 |
| Madison | Davidson | 37115 | 36.256, -86.715 |
| Hermitage | Davidson | 37076 | 36.196, -86.623 |
| Hendersonville | Sumner | 37075 | 36.305, -86.620 |
| Goodlettsville | Davidson | 37072 | 36.323, -86.713 |
| Nolensville | Williamson | 37135 | 35.952, -86.669 |
| Spring Hill | Maury | 37174 | 35.751, -86.930 |
| Columbia | Maury | 38401 | 35.615, -87.035 |
| Lebanon | Wilson | 37087, 37090 | 36.208, -86.291 |

- [ ] **Step 1: Write failing tests:**
  - `MARKETS.length === 17`; featured names in order equal the 8 from Global Constraints; slugs are unique and kebab-case (`la-vergne`, `mount-juliet`).
  - `SITE_DEFAULTS.brokeragePhone === null && agentPhone === null && agentEmail === null`.
  - `missingPublicSettings(SITE_DEFAULTS)` equals `['brokeragePhone', 'idxDisclaimerText']`.
  - With `brokeragePhone: '   '`, the phone is reported missing.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** per the interfaces.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(settings): markets and site settings defaults`.

### Task 4: Access rules and startup check

**Files:**
- Create: `src/server/config/access.ts`, `src/instrumentation.ts`
- Test: `tests/unit/server/config/access.test.ts`

**Interfaces:**
- Consumes: `AppEnv` (Task 2), `SiteSettings`, `missingPublicSettings` (Task 3).
- Produces:
  ```ts
  type AccessResolution = { isPublic: boolean; reasons: string[] };   // reasons empty iff isPublic
  function resolveAccess(env: AppEnv, settings: SiteSettings): AccessResolution;
  function assertStartupConfig(env: AppEnv): void;   // throws StartupConfigError
  type AccessDecision =
    | { action: 'allow'; headers: Record<string, string> }
    | { action: 'challenge' }            // 401 + WWW-Authenticate: Basic realm="Punya Homes Preview"
    | { action: 'misconfigured' };       // 503
  function decideAccess(input: { host: string; authorization: string | null },
                        env: AppEnv, access: AccessResolution): AccessDecision;
  ```
  This is a pure module (no `server-only`).
- Rules:
  - `resolveAccess` is public only if `PUBLIC_ACCESS==='public'`, `APP_MODE==='production'`, `LAUNCH_APPROVED`, `PROPERTY_DATA_PROVIDER!=='mock'`, and no missing public settings. Each failed condition adds exactly one reason string: `PUBLIC_ACCESS is not public`, `APP_MODE is not production`, `LAUNCH_APPROVED is not true`, `PROPERTY_DATA_PROVIDER is mock`, or `Missing setting: <key>`.
  - `assertStartupConfig` throws if `PROPERTY_DATA_PROVIDER==='authorized_idx'` and any of the following holds: `!IDX_AUTHORIZATION_CONFIRMED`, `!IDX_INTEGRATION_KIND`, or (Phase 1) always, with the message `Authorized IDX adapter is not implemented`.
  - `decideAccess`: if public, allow with `{}`. Otherwise headers are `{ 'X-Robots-Tag': 'noindex, nofollow' }`. If there is no password: allow when `host` (port stripped) is `localhost`, `127.0.0.1`, or `[::1]`; otherwise `misconfigured`. With a password: allow when the Basic credentials' password matches (any username, constant-time compare); otherwise `challenge`.
- `instrumentation.ts` `register()` calls `assertStartupConfig(getEnv())` and logs `resolveAccess(...).reasons` once as a warning when `PUBLIC_ACCESS==='public'` but access resolved private.

- [ ] **Step 1: Write failing tests:**
  - Defaults (Task 2) + `SITE_DEFAULTS` → `isPublic: false`, reasons include `PUBLIC_ACCESS is not public` and `Missing setting: brokeragePhone`.
  - A fully valid public env + complete settings → `{ isPublic: true, reasons: [] }`.
  - The same but `PROPERTY_DATA_PROVIDER: 'mock'` → private with the reason `PROPERTY_DATA_PROVIDER is mock`.
  - `assertStartupConfig` with `authorized_idx` throws even when `IDX_AUTHORIZATION_CONFIRMED` is true and the kind is `api`. With `mock` it does not throw.
  - `decideAccess` with no password: host `localhost:3000` → allow with the noindex header; `demo.example.app` → `misconfigured`.
  - With a password: correct Basic header → allow; wrong → challenge; missing → challenge; malformed base64 → challenge (no throw).
  - Public access → allow with no `X-Robots-Tag`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement.** Decode base64 with `atob` (works in Node and edge). Compare using a length-independent XOR loop.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(config): access resolution and startup guard`.

### Task 5: Private gate proxy and robots

**Files:**
- Create: `src/proxy.ts` (Next ≥ 16, `export function proxy`) **or** `src/middleware.ts` (Next < 16, `export function middleware`), plus `src/app/robots.ts`
- Test: `tests/unit/app/robots.test.ts`

**Interfaces:**
- Consumes: `getEnv`, `SITE_DEFAULTS`, `resolveAccess`, `decideAccess`.
- Produces: every response in private mode carries `X-Robots-Tag: noindex, nofollow`; `robots.ts` default export returns `{ rules: { userAgent: '*', disallow: '/' } }` when private, and `{ rules: { userAgent: '*', allow: '/' } }` when public.

- [ ] **Step 1: Write failing tests** for `robots()` under default env (disallow `/`). Use `vi.stubEnv` and reset the `getEnv` cache via an exported `__resetEnvCacheForTests()` from env.ts.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** robots and the proxy. The proxy builds `{ host: req.headers.get('host') ?? '', authorization: req.headers.get('authorization') }`, calls `decideAccess`, and maps the result to `NextResponse.next({ headers })`, a 401 with `WWW-Authenticate`, or a 503 with the body `Site access password is not configured.` The matcher covers all paths. (The proxy uses `SITE_DEFAULTS` directly in Phase 1. Phase 6 will pass cached DB settings.)
- [ ] **Step 4:** Run the unit tests (PASS). Then run `pnpm dev`; `curl -sI http://localhost:3000/` shows `x-robots-tag: noindex, nofollow`. Then run `curl -sI -H "Host: demo.example.app" http://localhost:3000/`, expecting `503`.
- [ ] **Step 5: Commit** `feat: private preview gate and robots`.

### Task 6: Design tokens, fonts, and UI primitives

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`
- Create: `src/components/ui/{Button,Badge,Card,Container,Input,Select,SectionHeading}.tsx`, `src/design/tokens.ts`
- Test: `tests/unit/design/contrast.test.ts`, `tests/unit/components/ui/button.test.tsx`

**Interfaces:**
- Produces:
  - `TOKENS` in `src/design/tokens.ts`: `navy900 #0F1B33`, `navy700 #1D2F55`, `gold500 #C8A24A`, `gold700 #8C6A1F`, `charcoal #23262B`, `surface #FFFFFF`, `surfaceMuted #F7F6F3`, `border #E5E2DA`, mirrored as `@theme` variables `--color-navy-900` and so on in globals.css.
  - Fonts via `next/font/google`: Playfair Display → `--font-heading`, Inter → `--font-sans`.
  - `<Button variant="primary"|"secondary"|"ghost"|"gold" size="md"|"lg" href?>`. It renders `<a>` (Next `Link`) when `href` is given, otherwise `<button>`, with a minimum height of 44px and a visible focus ring in gold500.
  - `<Badge tone="neutral"|"success"|"warning"|"demo">`. `<Card>`, `<Container>` (max-w-7xl, px-4 sm:px-6). `<Input label …>` and `<Select label options …>` always render an associated `<label>`. `<SectionHeading eyebrow? title subtitle?>`.

- [ ] **Step 1: Write failing tests:**
  - `contrast.test.ts` implements a WCAG relative-luminance helper inside the test file and asserts ≥ 4.5 for charcoal/surface, surface/navy900, surface/navy700, gold700/surface, and navy900/gold500. If a pair fails, adjust the token, not the threshold.
  - `button.test.tsx`: with `href="/search"` it renders a link with that href; without it, a `button` with `type="button"`; the `gold` variant has an accessible name from its children.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** the tokens, fonts, and primitives. Add `prefers-reduced-motion` handling for transitions and a skip link `Skip to main content` in the layout.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): design tokens and primitives`.

### Task 7: Header, footer, banners, and compliance components

**Files:**
- Create: `src/components/compliance/{BrokerageIdentification,DemoDataBanner,PrivatePreviewBanner,ToConfirm,EqualHousingStatement}.tsx`, `src/components/layout/{Header,MobileMenu,Footer,ComingSoon}.tsx`, the stub pages for `/search /buy /mortgage-calculator /about /contact /privacy /terms /fair-housing /accessibility`
- Modify: `src/app/layout.tsx`
- Test: `tests/unit/components/compliance/brokerage-identification.test.tsx`, `tests/unit/components/layout/footer.test.tsx`, `tests/unit/components/layout/header.test.tsx`

**Interfaces:**
- Consumes: `SiteSettings`, `getSiteSettings`, `getEnv`, `resolveAccess`.
- Produces:
  - `<BrokerageIdentification settings showPlaceholders variant="bar"|"footer"/>` renders `{agentDisplayName}, {agentTitle}`, then `{brokerageName}`, then the brokerage phone as a `tel:` link (digits only in the href). When the phone is null, it renders `<ToConfirm label="brokerage phone"/>` if `showPlaceholders` is true, otherwise nothing.
  - `<ToConfirm label/>` renders `[TO CONFIRM: {label}]` in a dashed warning style.
  - `<Header settings showPlaceholders/>` has a top bar (BrokerageIdentification `bar`), the wordmark `PUNYA HOMES` linking to `/`, the 6 nav links in order, and a `Find Your Home` Button → `/search`. Below `md`, the nav moves into `<MobileMenu>`: a button with `aria-expanded` and `aria-controls`, Escape closes it, and focus returns to the toggle.
  - `<Footer settings showPlaceholders showIdxDisclaimer/>` includes agent name and title, brokerage name and phone, agent phone and email (each a placeholder or hidden when null), links Privacy Policy `/privacy`, Terms of Use `/terms`, Fair Housing `/fair-housing`, Accessibility `/accessibility`, `<EqualHousingStatement/>`, and the IDX disclaimer text when `showIdxDisclaimer` is true and the text is non-null.
  - `<DemoDataBanner/>` reads `Demo data — fictional listings. Not real properties or MLS records.` `<PrivatePreviewBanner/>` reads `PRIVATE PREVIEW — not a public website.`
  - Layout: `showPlaceholders = env.APP_MODE === 'development'`. The demo banner shows when `PROPERTY_DATA_PROVIDER === 'mock'`; the private banner shows when `!access.isPublic`. Main content gets `id="main"`.
  - `<ComingSoon title/>` is a page stub: `{title}`, followed by `This page is coming in a later build phase.`
- [ ] **Step 1: Write failing tests:**
  - BrokerageIdentification with defaults and `showPlaceholders: true` contains `Realty ONE Group Music City`, `Punya Nepal`, and `[TO CONFIRM: brokerage phone]`. With `false`, the text `TO CONFIRM` is absent and there is no `tel:` link.
  - With `brokeragePhone: '(615) 555-0100'` the link href is `tel:6155550100`.
  - Footer: the 4 legal links have the exact hrefs; no `mailto:` appears when `agentEmail` is null.
  - Header: link names in order equal the 6 nav labels; `Find Your Home` → `/search`; the mobile toggle starts with `aria-expanded="false"`, becomes `true` on click, and returns to `false` on Escape.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** the components, layout wiring, and stub pages.
- [ ] **Step 4:** Run. Expected: PASS. In `pnpm dev`, the brokerage bar and banners are visible on `/` and every stub page.
- [ ] **Step 5: Commit** `feat(layout): header, footer, and compliance components`.

### Task 8: Listing domain, provider interface, mock provider, listing service

**Files:**
- Create: `src/domain/{listing,search,format}.ts`, `src/server/listings/{provider,factory,listing-service}.ts`, `src/server/listings/mock/{rng,generate,illustration,mock-provider}.ts`, `src/app/demo-images/[file]/route.ts`
- Test: `tests/unit/domain/format.test.ts`, `tests/unit/server/listings/generate.test.ts`, `tests/unit/server/listings/mock-provider.test.ts`, `tests/unit/server/listings/listing-service.test.ts`, `tests/unit/app/demo-images.test.ts`

**Interfaces:**
- Produces (domain; consumed by every later phase):
  ```ts
  type ListingStatus = 'active' | 'pending' | 'under_contract' | 'closed' | 'withdrawn' | 'unknown';
  type PropertyType = 'single_family' | 'townhome' | 'condo' | 'multi_family' | 'land';
  type ListingRef = { providerKey: string; listingId: string };
  type ListingMedia = { url: string; alt: string; order: number; kind: 'photo' | 'illustration' };
  type Listing = {
    ref: ListingRef; isDemo: boolean; mlsId: string | null; status: ListingStatus;
    price: number | null; propertyType: PropertyType;
    address: { line1: string; city: string; state: 'TN'; postalCode: string; county?: string; displayAddress: boolean };
    neighborhood?: string; geo?: { lat: number; lng: number; precision: 'exact' | 'approximate' };
    beds?: number; bathsFull?: number; bathsHalf?: number; sqft?: number; lotSizeAcres?: number;
    yearBuilt?: number; newConstruction?: boolean; garageSpaces?: number; hoaFeeMonthly?: number;
    taxAnnual?: number; daysOnMarket?: number; description?: string;
    interiorFeatures?: string[]; exteriorFeatures?: string[]; parking?: string[]; heatingCooling?: string[];
    schools?: { name: string; level: 'elementary' | 'middle' | 'high' }[];
    media: ListingMedia[];
    attribution: { sourceName: string; listingOfficeName?: string; listingAgentName?: string; disclaimerKey?: string };
    timestamps: { listedAt?: string; modifiedAt?: string; retrievedAt: string };
  };
  // search.ts: declare SortOption = 'newest'|'price_asc'|'price_desc'|'sqft_desc' and
  // SearchCriteria/SearchResult/FilterOptions types now (filled in Phase 2; fields per spec §5.6).
  // format.ts:
  function formatPrice(p: number | null): string;          // 425000 → "$425,000"; null → "Price not available"
  function formatBaths(full?: number, half?: number): string | null;  // (2,1) → "2.5 ba"; (undefined, undefined) → null
  function formatSqft(n?: number): string | null;          // 1850 → "1,850 sq ft"
  function formatPropertyType(t: PropertyType): string;    // 'single_family' → "Single-family", 'townhome' → "Townhome", 'condo' → "Condominium", 'multi_family' → "Multifamily", 'land' → "Land"
  function formatStatus(s: ListingStatus): string;         // 'under_contract' → "Under Contract"
  function listingPath(l: Listing): string;                // "/homes/123-lanternbrook-way-franklin-demo-0001"
  ```
  ```ts
  // provider.ts (server-only)
  type ProviderCapabilities = { kind: 'api' | 'widget'; supportsMapSearch: boolean; supportsFeatured: boolean;
    supportsStatusLookup: boolean; supportsSavedSearchSync: boolean; maxPageSize?: number };
  interface PropertyDataProvider {
    readonly key: string; readonly capabilities: ProviderCapabilities;
    searchProperties(c: SearchCriteria): Promise<SearchResult>;
    getPropertyById(id: string): Promise<Listing | null>;
    getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]>;
    getPropertyImages(id: string): Promise<ListingMedia[]>;
    getListingStatus(id: string): Promise<ListingStatus>;
    getAvailableFilters(): Promise<FilterOptions>;
  }
  class NotImplementedError extends Error {}
  // factory.ts
  function getPropertyDataProvider(env: AppEnv): PropertyDataProvider; // mock → MockPropertyProvider; authorized_idx → throws NotImplementedError
  // listing-service.ts
  type ListingService = { getFeatured(limit?: number): Promise<Listing[]>; getById(id: string): Promise<Listing | null> };
  function createListingService(provider: PropertyDataProvider, env: AppEnv): ListingService;
  function getListingService(): ListingService;  // cached, uses getEnv()
  // mock
  function mulberry32(seed: number): () => number;
  function generateDemoListings(opts: { seed: number; count: number; markets: Market[]; referenceDate: string }): Listing[];
  function renderDemoIllustration(opts: { seed: number; propertyType: PropertyType; label: string }): string; // SVG markup
  class MockPropertyProvider implements PropertyDataProvider { constructor(listings: Listing[]) }
  ```
- Generator rules (seed `20261121`, `count: 120`, `referenceDate: '2026-11-01'`; never `Date.now()`):
  - About 70% in featured markets (asserted 65–75%); every market ≥ 3 listings.
  - Type mix: about 55% single_family, 15% townhome, 12% condo, 8% multi_family, 10% land. Land has no beds, baths, sqft, or garage; it has `lotSizeAcres` 0.5–20.
  - Beds 1–6 (condo 1–3), baths 1–5, sqft 600–6500, lot 0.05–2.5 (non-land), year 1955–2026 (`newConstruction` iff year ≥ 2025), garage 0–3, HOA for all condos and townhomes and about 30% of single-family.
  - Price is scaled by market tier (Brentwood and Franklin highest; Antioch, La Vergne, and Columbia lowest) and sqft, rounded to $100.
  - Status: about 75% active, 10% pending, 8% under_contract, 7% closed. `daysOnMarket` 0–180; `listedAt` = referenceDate minus daysOnMarket.
  - Addresses: street number 100–9899 plus a fictional street from a built-in list of compound names (e.g. `Lanternbrook Way`, `Quillmeadow Lane`). City and ZIP come from the market. `geo` is the center ± 0.02 with `precision: 'approximate'`. `neighborhood` comes from a fictional subdivision list.
  - Every listing has `isDemo: true`, `mlsId: DEMO-0001…DEMO-0120`, `ref.providerKey: 'mock'`, `ref.listingId` equal to the mlsId lowercased, and `attribution.sourceName: 'Demo listing — fictional, not an MLS record.'`.
  - 4–8 media items: `/demo-images/{listingId}-{n}.svg`, `kind: 'illustration'`, alt `Illustration of a {type} (demo listing)`.
  - `description` is generic, built from facts with no invented claims. Features come from fixed lists. `schools` stays undefined (no fabricated school data).
- Mock featured: the first active listing (by mlsId) in each featured market, in featured order, up to `limit` (default 6).
- Listing service: when `env.APP_MODE === 'production'`, it drops `isDemo` listings from all results (`getById` returns null for them).
- Demo image route: parses `{listingId}-{n}.svg`; 404 when `APP_MODE === 'production'`, when the listing is unknown, or when the file name is malformed; otherwise `Content-Type: image/svg+xml` with a 1-day cache.

- [ ] **Step 1: Write failing tests:**
  - **format:** the exact strings above; `formatPrice(null)`; `formatBaths(undefined, undefined) === null`; `formatSqft(undefined) === null`.
  - **generate:** `count 120`; deterministic (two calls deep-equal); featured share 0.65–0.75; each market ≥ 3; all 5 types present; all land listings have `beds === undefined`; all `isDemo`; mlsIds unique and matching `/^DEMO-\d{4}$/`; no `schools`; every `listedAt` ≤ `2026-11-01`.
  - **illustration:** the output starts with `<svg`, contains `Illustration`, and has the same output for the same seed.
  - **mock-provider:** `getFeaturedProperties()` returns 6 listings whose cities equal the first 6 featured markets in order; `getPropertyById('demo-0001')` is not null; an unknown id returns null; `searchProperties` throws `NotImplementedError` in Phase 1.
  - **listing-service:** production env + mock provider → `getFeatured()` is `[]` and `getById('demo-0001')` is null; development env → 6 listings.
  - **demo-images:** a valid file gives 200 with the svg type; `nope.svg` gives 404; production env gives 404.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** per the interfaces (the generator is the only algorithmic part; rules above).
- [ ] **Step 4:** Run. Expected: PASS. `pnpm typecheck` is clean.
- [ ] **Step 5: Commit** `feat(listings): domain, provider interface, mock provider, listing service`.

### Task 9: Homepage

**Files:**
- Create: `src/components/listings/{ListingCard,ListingImage}.tsx`, `src/components/home/{Hero,QuickSearchForm,PopularLocations,FeaturedProperties,WhyPunya,BuyerConsultation}.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/unit/components/listings/listing-card.test.tsx`, `tests/unit/components/home/quick-search-form.test.tsx`, `tests/unit/components/home/popular-locations.test.tsx`

**Interfaces:**
- Consumes: `getListingService().getFeatured(6)`, `getSiteSettings()`, format helpers, UI primitives.
- Produces:
  - `<ListingCard listing/>` shows the image (first media), `formatPrice`, address line1 and city/ZIP (or `Address withheld` when `displayAddress` is false), beds/baths/sqft only when present, `formatPropertyType`, a status Badge, a DEMO Badge (`tone="demo"`, text `DEMO`) **whenever `isDemo`**, and a `View Details` link to `listingPath(listing)`. It has no favorite button yet (Phase 4 adds it to this card).
  - `<ListingImage media priority?/>` uses `next/image` with `unoptimized` for `.svg` and fixed 4:3 aspect.
  - `buildSearchHref(values: { location?: string; minPrice?: string; maxPrice?: string; beds?: string; baths?: string }): string`, exported from QuickSearchForm. It trims values, drops empty ones, maps `location` → `q`, and returns `/search` plus a query string only if any value is non-empty.
  - `<QuickSearchForm/>` (client): Location text input; Min and Max price selects ($100k steps to $1M, then $1.25M, $1.5M, $2M, $3M+); Beds (Any, 1+…5+); Baths (Any, 1+…4+); a `Search` button. On submit it calls `router.push(buildSearchHref(values))`.
  - `<Hero settings/>`: headline and subtext from settings; the tagline as an eyebrow; QuickSearchForm; a `Contact Punya` secondary button → `/contact`. The background is `settings.heroImageUrl` when set, otherwise a navy gradient with a subtle inline SVG skyline/rooftop pattern (no photo).
  - `<PopularLocations markets/>`: 8 featured cards in order, each a link to `/search?city={slug}` with the market name and county.
  - `<FeaturedProperties listings/>`: a heading plus a responsive grid (1/2/3 columns); an empty state `Featured homes will appear here.` when the list is empty.
  - `<WhyPunya settings/>`: heading `Why work with Punya?`, intro (settings value or, in dev, `<ToConfirm label="introduction"/>`), and exactly 5 items: `Personalized buyer assistance`, `Local market knowledge`, `Property search support`, `Showing coordination`, `Guidance through the buying process`, each with a one-sentence neutral description that makes no claims.
  - `<BuyerConsultation settings/>`: `consultationText`, plus a `Schedule a Buyer Consultation` button → `/contact?type=consultation`.
- [ ] **Step 1: Write failing tests:**
  - **ListingCard** with a generated demo listing shows `DEMO`, a `View Details` link equal to `listingPath`, and a status label. With `{ price: null, sqft: undefined }` it shows `Price not available` and the rendered text matches none of `/NaN|null|undefined|\b0 sq ft/`. A land listing shows no `bd` or `ba`.
  - **buildSearchHref:** `({})` → `/search`; `({ location: '  ', beds: '' })` → `/search`; `({ location: 'Franklin', beds: '3' })` → `/search?q=Franklin&beds=3`.
  - **PopularLocations** renders 8 links with hrefs `/search?city=nashville`, …, `/search?city=mount-juliet` in order.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement** the components and the homepage, composing Hero → PopularLocations → FeaturedProperties → WhyPunya → BuyerConsultation. Set page metadata: title `Punya Homes | Homes for Sale in Middle Tennessee`, plus a description.
- [ ] **Step 4:** Run. Expected: PASS. Check `pnpm dev` visually at 375px and 1280px widths.
- [ ] **Step 5: Commit** `feat(home): homepage with featured demo listings`.

### Task 10: End-to-end checks, doc reconciliation, setup notes

**Files:**
- Create: `tests/e2e/home.spec.ts`, `docs/SETUP.md`
- Modify: `CLAUDE.md` (Commands section), `ARCHITECTURE.md`, `IDX_INTEGRATION.md`, `IMPLEMENTATION_PLAN.md`, `PROJECT_CONTEXT.md`

- [ ] **Step 1: Write the e2e tests** (run on the desktop, phone, and tablet projects):
  - `/` responds with header `x-robots-tag: noindex, nofollow`.
  - The heading `Your Next Home Starts Here` is visible; `Realty ONE Group Music City` appears in both the header and the footer.
  - The demo and private banners are visible.
  - The featured section has 6 cards, and every card contains `DEMO` (count of DEMO badges equals count of cards).
  - Filling Location `Franklin` + Beds `3+` and submitting navigates to `/search?q=Franklin&beds=3`.
  - Clicking the `Brentwood` location card navigates to `/search?city=brentwood`.
  - Phone project only: the nav is hidden; the menu toggle opens it; `About Punya` is reachable.
  - `/robots.txt` contains `Disallow: /`.
- [ ] **Step 2:** `pnpm test:e2e`. Expected: all pass on 3 projects. Fix failures in the owning task's code.
- [ ] **Step 3: Reconcile docs with the design:**
  - Env names become `PROPERTY_DATA_PROVIDER` / `IDX_INTEGRATION_KIND`.
  - `townhouse` becomes `townhome`.
  - Buyer accounts become "no buyer accounts; admin-only sign-in" (ARCHITECTURE §2, §6, §7; PROJECT_CONTEXT).
  - IMPLEMENTATION_PLAN phases point to design §5.14.
  - Mortgage calculator is moved from out-of-scope to in-scope.
  - Add 50 → 120 demo listings.
- [ ] **Step 4: Write `docs/SETUP.md`** (prerequisites, `pnpm install`, `cp .env.example .env.local`, `pnpm dev`, test commands, what the banners mean) and fill in the CLAUDE.md Commands section.
- [ ] **Step 5: Full verification:** `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm test:e2e`. Expected: all succeed.
- [ ] **Step 6: Commit** `test(e2e): homepage checks; docs: reconcile with approved design`.

---

## Phase 1 exit (report to owner)

Run the app, check for errors, run all tests, and report what was completed and what remains (Phase 2: Postgres + 120-listing seed persisted, search page). Wait for the owner's approval before writing the Phase 2 plan.
