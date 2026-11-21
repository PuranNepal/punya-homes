# Phase 2: Mock Property Database and Search — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Demo listings are stored in a local Postgres database. A full `/search` page offers every spec filter, URL-synced state, sorting, pagination, list and map views, and empty and error states. There are also city landing pages. All listing data still flows only through the listing service.

**Architecture:**
- Docker Compose runs Postgres; Prisma stores each demo listing as validated JSON in a `DemoListing` table, seeded from the Phase 1 generator.
- `MockPropertyProvider` reads listings through a `DemoListingSource` and filters, sorts and pages in memory with pure functions. (120 rows; the IDX adapter will do its own server-side search later.)
- The search page is a server component that parses the URL into `SearchCriteria`, redirecting to a canonical URL when the query has blank or invalid params.
- A client filter panel updates the URL. The map is a client-only MapLibre component.

**Tech Stack:** As Phase 1, plus Docker Compose (`postgres:17`), Prisma 7 (latest stable, with `@prisma/adapter-pg`), and `maplibre-gl` (latest stable).

**Spec:** [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](../specs/2026-11-21-punya-homes-website-design.md) §5.3, §5.4, §5.6, §5.5 (`/search` and `/homes-for-sale/[city]` rows), §5.12, §5.13. Copy source: [owner-website-spec-2026-11-21.md](../specs/owner-website-spec-2026-11-21.md) §3. Rules: [CLAUDE.md](../../../CLAUDE.md).

**Prerequisite:** Docker Desktop must be running. The executor checks with `docker info`; if Docker is not running, it asks the owner to start it.

## Global Constraints

- Everything in the Phase 1 plan's Global Constraints still applies.
- Prisma: use the **installed** Prisma docs/CLI output, not memory. Prisma 7 uses `prisma.config.ts` and a driver adapter (`@prisma/adapter-pg`). Pin exact versions in `package.json`. Do not use the `8.x` release candidates.
- No real addresses, photos or MLS data. The seed is the Phase 1 generator: seed `20261121`, count `120`, reference date `2026-11-01`.
- Filters (owner spec §3):
  - **Location:** one box matching city, ZIP, address or neighborhood.
  - **Price:** min and max.
  - **Beds:** Any, 1+ … 5+.
  - **Baths:** Any, 1+ … 4+.
  - **Property type:** multi-select of Single-family, Townhome, Condominium, Multifamily, Land.
  - **More filters:** sqft min/max, minimum lot acres, year built min/max, garage (Any, 1+, 2+, 3+), new construction, max HOA per month, listing status, max days on market.
- Sort labels (exact): `Newest listings`, `Lowest price`, `Highest price`, `Largest square footage` (values `newest`, `price_asc`, `price_desc`, `sqft_desc`). Default sort: `newest`.
- Page size: 24. Default statuses when none is selected: `active` only. The status filter offers Active, Pending, Under Contract and Closed.
- URL params (canonical order and names): `q, city, minPrice, maxPrice, beds, baths, types, minSqft, maxSqft, minLot, minYear, maxYear, garage, newConstruction, maxHoa, status, maxDom, sort, page, view`.
  - `types` and `status` are comma-separated.
  - `newConstruction=1`, `view=map`.
  - Defaults (`sort=newest`, `page=1`, `view=list`) are omitted.
- Map tiles: in development only, `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, with the attribution `© OpenStreetMap contributors`. A `MAP_TILE_URL` env var overrides it. If `APP_MODE=production` and `MAP_TILE_URL` is unset, the map view is hidden (decision D2).
- Unsupported filters are never rendered. What renders comes only from `FilterOptions.supports`.

## Review Focus

1. **Junk in the URL.** Inputs like `?beds=abc&minPrice=900000&maxPrice=100000&page=999&city=atlantis&q=` should redirect to a clean canonical URL: drop invalid values and unknown cities, swap a reversed price range, and clamp `page` to the last page. They must not crash or show a blank page. Tests: Tasks 3 and 6.
2. **Database down or not seeded.** `/search` shows the error state with a "Try again" button. The homepage shows its "Featured homes will appear here." empty state instead of crashing. Tests: Tasks 2 and 6.
3. **Fast filter changes.** Typing in the location box or number fields is debounced (400 ms). Results must always match the final URL; an older response must never overwrite a newer one. Test: Task 10.
4. **Back button.** After changing filters, pressing Back restores both the previous results and the previous filter controls. Test: Task 10.
5. **Listings without coordinates.** A listing with no `geo` gets no map pin, rather than a pin at 0,0. It still appears in the list. Test: Task 8.

## File Structure

```
docker-compose.yml                         # postgres:17 (Mailpit arrives in Phase 3)
prisma.config.ts, prisma/schema.prisma     # DemoListing model
prisma/seed.ts                             # upserts generator output
src/server/db/client.ts                    # Prisma client singleton (server-only)
src/domain/listing-schema.ts               # Zod schema mirroring Listing
src/domain/search-params.ts                # parseSearchParams / toQueryString (pure)
src/domain/format.ts                       # (modify) zero handling
src/server/listings/mock/demo-source.ts    # DemoListingSource + Prisma + static implementations
src/server/listings/mock/search.ts         # filterListings, sortListings, paginate, buildFilterOptions
src/server/listings/mock/mock-provider.ts  # (modify) search, filters, latency/failure injection
src/server/listings/listing-service.ts     # (modify) search, getAvailableFilters, count
src/app/search/page.tsx, error.tsx, loading.tsx, actions.ts
src/app/homes-for-sale/[city]/page.tsx
src/components/search/{SearchFilters,FilterSheet,SortSelect,ResultsHeader,Pagination,ViewToggle,EmptyResults,SearchMap,SearchResults}.tsx
tests/unit/...                             # mirrors src
tests/contract/provider-contract.ts        # shared suite any provider must pass
tests/integration/*.test.ts                # needs Docker Postgres (pnpm test:db)
tests/e2e/search.spec.ts
```

---

### Task 1: Postgres, Prisma, and the demo seed

**Files:**
- Create: `docker-compose.yml`, `prisma.config.ts`, `prisma/schema.prisma`, `prisma/seed.ts`, `src/server/db/client.ts`, `vitest.integration.config.ts`, `tests/integration/seed.test.ts`
- Modify: `package.json` (scripts), `.env.example`, `vitest.config.ts` (exclude `tests/integration`)

**Interfaces:**
- Produces:
  - Scripts:
    - `pnpm db:up` → `docker compose up -d db`
    - `pnpm db:migrate` → `prisma migrate dev`
    - `pnpm db:seed` → runs `prisma/seed.ts`
    - `pnpm db:reset` → `prisma migrate reset --force`, then seed
    - `pnpm test:db` → `vitest run --config vitest.integration.config.ts`
  - Env `DATABASE_URL=postgresql://punya:punya_dev_only@localhost:5433/punya_homes`. The port is 5433 to avoid clashing with a local Postgres. The password is dev-only and appears in `.env.example` with a comment saying so.
  - Model:
    ```prisma
    model DemoListing {
      id        String   @id            // listingId, e.g. "demo-0001"
      mlsId     String   @unique
      data      Json                    // full Listing, validated with listingSchema on read
      createdAt DateTime @default(now())
      updatedAt DateTime @updatedAt
    }
    ```
  - `getDb(): PrismaClient`: a singleton reused across dev hot reloads via `globalThis`; server-only.
  - `seedDemoListings(db: PrismaClient): Promise<number>`, exported from `prisma/seed.ts`. It upserts every generated listing by id and returns the count.
- [ ] **Step 1:** Run `docker info`. If it fails, stop and ask the owner to start Docker Desktop.
- [ ] **Step 2:** Add deps: `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg` (latest stable 7.x Prisma) and `tsx` (dev, for the seed). Write `docker-compose.yml`: service `db`, image `postgres:17`, port `5433:5432`, a named volume, and a healthcheck using `pg_isready`.
- [ ] **Step 3: Write the failing integration test** `tests/integration/seed.test.ts`:
  - after `seedDemoListings(getDb())`, `db.demoListing.count() === 120`;
  - seeding twice still gives 120;
  - `findUnique({ where: { id: "demo-0001" } })` has `mlsId === "DEMO-0001"`.
- [ ] **Step 4:** Run `pnpm db:up && pnpm test:db`. Expected: FAIL (no schema / seed module).
- [ ] **Step 5:** Implement the schema, the config, the first migration (`pnpm db:migrate --name demo_listings`), the client and the seed.
- [ ] **Step 6:** Run `pnpm test:db` (expected PASS), then `pnpm test` (expected: unit tests unaffected, PASS).
- [ ] **Step 7: Commit** `feat(db): postgres, prisma, and demo listing seed`.

### Task 2: Listing schema and demo data source

**Files:**
- Create: `src/domain/listing-schema.ts`, `src/server/listings/mock/demo-source.ts`
- Modify: `src/server/listings/factory.ts`, `src/app/demo-images/[file]/route.ts`, `src/app/page.tsx`
- Delete: `src/server/listings/mock/demo-data.ts`. Its constants move to `demo-source.ts`.
- Test: `tests/unit/domain/listing-schema.test.ts`, `tests/unit/server/listings/demo-source.test.ts`, `tests/integration/demo-source.test.ts`

**Interfaces:**
- Produces:
  ```ts
  const listingSchema: z.ZodType<Listing>;   // mirrors src/domain/listing.ts exactly
  interface DemoListingSource { loadAll(): Promise<Listing[]> }
  class StaticDemoListingSource implements DemoListingSource { constructor(listings: Listing[]) }
  class PrismaDemoListingSource implements DemoListingSource {
    constructor(db: PrismaClient, opts?: { ttlMs?: number })  // default ttl 30_000; caches loadAll
  }
  class DemoDataUnavailableError extends Error {}           // DB unreachable or empty table
  const DEMO_SEED = 20261121, DEMO_COUNT = 120, DEMO_REFERENCE_DATE = "2026-11-01";
  ```
- Rules:
  - `PrismaDemoListingSource` validates every row with `listingSchema`. Invalid rows are skipped, and a warning is logged with the id only.
  - It throws `DemoDataUnavailableError` when the query fails or no valid rows are returned.
  - The factory now builds `new MockPropertyProvider(new PrismaDemoListingSource(getDb()))`. The `MockPropertyProvider` constructor changes to take a `DemoListingSource`; Task 4 consumes this.
  - The demo image route looks listings up through the provider: `getListingService().getById(listingId)`, ignoring the production demo filter — that route already returns 404 in production.
  - The homepage catches `DemoDataUnavailableError` from `getFeatured` and renders the empty state. Any other error is rethrown.
- [ ] **Step 1: Write failing tests:**
  - **Schema:** every generated listing parses; a listing with `price: "abc"` fails; a land listing with no beds parses.
  - **Static source:** returns what it was given.
  - **Prisma source** (integration): returns 120 after seeding; a second call within the TTL performs no query (spy on `findMany`); a corrupted row (`data: {}`) is skipped and the other rows are still returned.
  - **Empty table:** `loadAll` rejects with `DemoDataUnavailableError`.
  - **Homepage helper:** a source that throws `DemoDataUnavailableError` makes `getFeatured` reject with that error. The page-level handling is tested e2e in Task 10.
- [ ] **Step 2:** Run `pnpm test`, then `pnpm test:db`. Expected: FAIL.
- [ ] **Step 3:** Implement. Update the Phase 1 mock-provider and listing-card tests to build `new MockPropertyProvider(new StaticDemoListingSource(generated))`.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5: Commit** `feat(listings): validated demo data source backed by postgres`.

### Task 3: Search URL parsing and canonical form

**Files:**
- Create: `src/domain/search-params.ts`
- Test: `tests/unit/domain/search-params.test.ts`

**Interfaces:**
- Consumes: `SearchCriteria`, `SortOption` (`src/domain/search.ts`), `Market[]`.
- Produces:
  ```ts
  type SearchView = "list" | "map";
  type ParsedSearch = { criteria: SearchCriteria; view: SearchView };
  type RawParams = Record<string, string | string[] | undefined>;  // Next searchParams shape
  function parseSearchParams(raw: RawParams, markets: Market[]): ParsedSearch;
  function toQueryString(parsed: ParsedSearch): string;  // canonical; "" when all defaults
  const PAGE_SIZE = 24;
  ```
- Parsing rules:
  - Array values use the first item.
  - Values are trimmed; blank means absent.
  - Integers must be whole, non-negative and ≤ 100,000,000. `beds` is capped at 1–5 and `baths` at 1–4; anything else is dropped.
  - `city` must be a known market slug; otherwise it is dropped.
  - `types` and `status` keep only known values, are de-duplicated and are put in the fixed spec order. If none remain, the param is dropped.
  - If min > max for price, sqft or year, the pair is swapped.
  - `page` is ≥ 1; clamping to the last page happens in Task 6.
  - `newConstruction` is true only for `1`.
  - `view` is `map` only for `map`.
  - `q` is limited to 100 characters.
  - The criteria field mapping is `beds → minBeds`, `baths → minBaths`, `minLot → minLotAcres`, `minYear/maxYear → minYearBuilt/maxYearBuilt`, `garage → minGarage`, `status → statuses`, and `maxDom → maxDaysOnMarket`.
- [ ] **Step 1: Write failing tests:**
  - `parseSearchParams({}, MARKETS)` gives `{ criteria: { sort: "newest", page: 1 }, view: "list" }` and `toQueryString` gives `""`.
  - `{ q: "", beds: "", city: "atlantis" }` gives an empty query string.
  - `{ beds: "abc", baths: "9" }` drops both.
  - `{ minPrice: "900000", maxPrice: "100000" }` gives the query `minPrice=100000&maxPrice=900000`.
  - `{ types: "land,condo,bogus,condo" }` gives `types=condo,land`.
  - `{ city: "la-vergne", sort: "price_asc", page: "2", view: "map" }` gives `city=la-vergne&sort=price_asc&page=2&view=map`.
  - Round trip: `toQueryString(parseSearchParams(parse(x)))` equals `toQueryString(parseSearchParams(x))` for each case.
  - A 300-character `q` is cut to 100.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with Zod per field (`safeParse`; a failing field is dropped, never the whole object).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(search): url parsing and canonical query strings`.

### Task 4: Filtering, sorting, paging, and the mock provider's search

**Files:**
- Create: `src/server/listings/mock/search.ts`, `tests/contract/provider-contract.ts`
- Modify: `src/server/listings/mock/mock-provider.ts`, `src/server/config/env.ts` (add `MOCK_LATENCY_MS`, `MOCK_FAILURE_RATE`)
- Test: `tests/unit/server/listings/search.test.ts`, `tests/unit/server/listings/mock-contract.test.ts`

**Interfaces:**
- Produces:
  ```ts
  function matchesCriteria(l: Listing, c: SearchCriteria, markets: Market[]): boolean;
  function sortListings(ls: Listing[], sort: SortOption): Listing[];   // stable; tie-break mlsId asc
  function paginate<T>(items: T[], page: number, pageSize: number): { items: T[]; page: number; totalPages: number };
  function buildFilterOptions(markets: Market[]): FilterOptions;       // mock supports every filter
  function runProviderContract(name: string, make: () => PropertyDataProvider): void;  // registers vitest tests
  // env additions (dev only; both ignored when APP_MODE=production):
  //   MOCK_LATENCY_MS: integer 0–10000, default 0;
  //   MOCK_FAILURE_RATE: number 0–1, default 0
  ```
- Filter semantics:
  - **Location (`q`):** case-insensitive substring match on any of: city name, ZIP (exact digits), `address.line1` (only when `displayAddress`), neighborhood.
  - **City:** the listing's city equals the market name.
  - **Price filters:** listings with `price: null` are excluded.
  - **Beds:** `beds ≥ minBeds`; `undefined` fails.
  - **Baths:** total baths = `bathsFull + 0.5 × bathsHalf`, compared `≥ minBaths`; `undefined` fails.
  - **Numeric min/max filters (sqft, lot, year, HOA):** an undefined value fails whenever that filter is set. Exception: `maxHoa` treats undefined HOA as 0, since "no HOA" passes.
  - **`minGarage`:** `garageSpaces ≥ n`.
  - **`newConstruction`:** true only.
  - **Statuses:** the default is `["active"]`.
  - **`maxDaysOnMarket`:** `daysOnMarket ≤ n`.
- Sort semantics:
  - **Newest:** `listedAt` descending.
  - **Price:** null prices last in both directions.
  - **Largest square footage:** undefined last.
- Mock provider:
  - `searchProperties` runs `loadAll`, filter, sort, then paginate; `total` is the number of matches.
  - `getAvailableFilters` returns `buildFilterOptions(MARKETS)`.
  - Latency and failure injection apply before every method: sleep for the latency, then throw `new Error("Simulated provider failure")` when `random() < rate`.
- Contract suite (every provider must pass):
  - search with `{}` returns `≤ pageSize` items and `total ≥ items.length`;
  - every returned listing has `attribution.sourceName`;
  - `getPropertyById` of the first result round-trips by `ref.listingId`;
  - an unknown id returns null;
  - `getListingStatus` of an unknown id is `"unknown"`;
  - `price_asc` results are non-decreasing (ignoring trailing nulls);
  - page 2 does not overlap page 1;
  - `getAvailableFilters().propertyTypes` is non-empty.
- [ ] **Step 1: Write failing tests:**
  - Each filter alone against `generateDemoListings`: every result satisfies the rule, and at least 1 result exists (the data was designed for this).
  - Combination `{ city: "franklin", minBeds: 3, propertyTypes: ["single_family"] }` returns ≥ 1 result, all matching.
  - `{ city: "columbia", minPrice: 5_000_000 }` returns 0.
  - Land is excluded by `minBeds: 1`.
  - `maxHoa: 0` keeps listings with no HOA.
  - The default status yields only active listings.
  - `paginate` of 120 items: page 5 of size 24 has 24 items; page 6 is clamped to 5 with `totalPages` 5.
  - Each sort's ordering and null placement.
  - The contract suite runs for the mock.
  - Failure injection with rate 1 rejects; in production mode it never rejects.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(listings): mock search, filters, and provider contract tests`.

### Task 5: Listing service search API and zero-value formatting

**Files:**
- Modify: `src/server/listings/listing-service.ts`, `src/domain/format.ts`
- Test: `tests/unit/server/listings/listing-service.test.ts` (extend), `tests/unit/domain/format.test.ts` (extend)

**Interfaces:**
- Produces:
  ```ts
  type ListingService = {
    getFeatured(limit?: number): Promise<Listing[]>;
    getById(id: string): Promise<Listing | null>;
    search(c: SearchCriteria): Promise<SearchResult>;     // demo filter applied; total recomputed
    getAvailableFilters(): Promise<FilterOptions>;
  };
  ```
- Rules:
  - In production, `search` removes `isDemo` listings and sets `total` to the remaining count.
  - Formatting: `formatPrice(0)` → `"Price not available"`, `formatSqft(0)` → `null`, `formatBeds(0)` → `"Studio"`, `formatBaths(0, 0)` → `null`. IDX feeds often use 0 to mean unknown.
- [ ] **Step 1: Write failing tests** for the four format cases, plus: in production, a mock search returns `{ listings: [], total: 0 }`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(listings): service search api; treat zero values as unknown`.

### Task 6: Search page (server): results, sort, pagination, empty and error states

**Files:**
- Create: `src/app/search/page.tsx` (replaces the stub), `src/app/search/error.tsx`, `src/app/search/loading.tsx`, `src/components/search/{SearchResults,ResultsHeader,SortSelect,Pagination,EmptyResults}.tsx`
- Test: `tests/unit/components/search/pagination.test.tsx`, `tests/unit/components/search/results-header.test.tsx`, `tests/unit/components/search/empty-results.test.tsx`, `tests/unit/app/search-page.test.ts`

**Interfaces:**
- Consumes: `parseSearchParams`, `toQueryString`, `getListingService().search`, `ListingCard`.
- Produces:
  - `resolveSearchRedirect(raw: RawParams, parsed: ParsedSearch, totalPages: number | null): string | null`. This pure helper is exported from `page.tsx`'s sibling `src/app/search/canonical.ts`. It returns `/search?…` when the canonical query differs from the raw query (including `page` clamped to `totalPages`), otherwise `null`.
  - The page calls `redirect()` with the helper's result.
  - `<ResultsHeader total page totalPages/>`: text `{total} homes` (`1 home` when singular), plus `Page {page} of {totalPages}` when `totalPages > 1`. It is an `aria-live="polite"` region.
  - `<SortSelect value/>` (client) changes the `sort` param, resets `page`, and uses `router.replace` with `{ scroll: false }`.
  - `<Pagination page totalPages buildHref/>`: Previous and Next links, plus up to 5 numbered links. The current page has `aria-current="page"`. It renders nothing when `totalPages ≤ 1`.
  - `<EmptyResults hasFilters/>`: `No homes match your search.` plus a `Clear all filters` link to `/search` when `hasFilters`.
  - `error.tsx` (client): `We couldn't load homes right now.` plus a `Try again` button that calls `reset()`.
  - `loading.tsx`: skeleton cards.
  - Metadata title: `Search Homes | Punya Homes`, or `Homes for Sale in {City}, TN | Punya Homes` when a city is set.
- [ ] **Step 1: Write failing tests:**
  - **resolveSearchRedirect:**
    - `({beds:"abc"})` → `"/search"`;
    - an already-canonical query → `null`;
    - `page=9` with `totalPages` 5 → `…page=5`;
    - `page=2` with `totalPages` 0 → `"/search"`, dropping the page;
    - `{ q: "", beds: "" }` → `"/search"` (this fixes the Phase 1 no-JS blank params).
  - **Pagination:** page 1 of 5 has no Previous link, has `aria-current` on 1, and its Next href is `…page=2`; with 1 page it renders nothing.
  - **ResultsHeader:** `1 home` and `120 homes`.
  - **EmptyResults:** the clear link appears only when filters are set.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3: Implement the page.**
  - The page awaits `searchParams`, parses, runs `search`, computes `totalPages`, then redirects if needed.
  - Render order: header, filters (Task 7 slot), view toggle (Task 8 slot), results grid (1/2/3 columns) or map, pagination.
  - Every card shows DEMO when `isDemo` (inherited from ListingCard).
- [ ] **Step 4:** Run (PASS). Then manually: `pnpm dev`, open `/search?beds=abc`, and confirm the redirect to `/search` showing `{N} homes`.
- [ ] **Step 5: Commit** `feat(search): results page with sort, pagination, and states`.

### Task 7: Filter panel with URL sync (desktop and mobile)

**Files:**
- Create: `src/components/search/SearchFilters.tsx` (client), `src/components/search/FilterSheet.tsx` (client), `src/app/search/actions.ts`
- Modify: `src/app/search/page.tsx`
- Test: `tests/unit/components/search/search-filters.test.tsx`

**Interfaces:**
- Consumes: `FilterOptions`, `ParsedSearch`, `toQueryString`, `parseSearchParams`.
- Produces:
  - `<SearchFilters parsed options locationSuggestions/>`. `locationSuggestions: string[]` holds city names, ZIPs and neighborhoods from the server (de-duplicated, sorted) and is rendered as a `<datalist>` on the Location input.
    - The primary row shows Location, Price min/max, Beds, Baths and a property type multi-select.
    - A `More filters` disclosure holds the rest.
    - Only filters whose `options.supports.*` flag is true are shown (Land appears only if it is in `options.propertyTypes`).
    - Every change builds the next `ParsedSearch` with `page` reset to 1, then calls `router.replace("/search?" + toQueryString(next), { scroll: false })` inside `startTransition`.
    - Text and number inputs debounce for 400 ms; selects and checkboxes apply immediately.
    - Controls re-sync from props when the URL changes (Back button): the component is keyed by the canonical query string.
    - Shows a `Clear all` button when any filter is set.
  - `<FilterSheet>`: below `lg`, a `Filters` button (with a count of active filters) opens a full-screen dialog (`role="dialog"`, `aria-modal`, focus trapped, Escape closes) holding the same controls. It has a footer button `Show {n} homes`, where n comes from the `countSearchResults` server action, and a `Clear all` button.
  - `countSearchResults(query: string): Promise<number>` (server action in `actions.ts`) re-parses the query and returns `search(...).total`. It never trusts client input beyond parsing.
- [ ] **Step 1: Write failing component tests** (mock `next/navigation` and the action):
  - selecting Beds `3+` calls replace with `/search?beds=3`;
  - with an existing `?city=franklin&page=3`, changing sort is not this component's job, and changing Baths gives `city=franklin&baths=2` (page dropped);
  - typing `Frank` calls replace once, after 400 ms (fake timers), with `q=Frank`;
  - with `options.supports.daysOnMarket=false`, `Max days on market` is absent;
  - the type multi-select gives `types=single_family,condo` in spec order regardless of click order;
  - `Clear all` gives `/search`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Labels follow owner spec §3 (`Minimum square footage`, `Maximum square footage`, `Lot size (min acres)`, `Year built`, `Garage`, `New construction`, `HOA fee (max / month)`, `Listing status`, `Days on market (max)`).
- [ ] **Step 4:** Run (PASS). Manual check in `pnpm dev` at 1280px and 390px.
- [ ] **Step 5: Commit** `feat(search): filter panel with url sync and mobile sheet`.

### Task 8: Map view

**Files:**
- Create: `src/components/search/SearchMap.tsx` (client; imported with `next/dynamic`, `ssr: false`), `src/components/search/ViewToggle.tsx`, `src/components/search/map-pins.ts`
- Modify: `src/app/search/page.tsx`, `src/server/config/env.ts` (add optional `MAP_TILE_URL`), `.env.example`
- Test: `tests/unit/components/search/map-pins.test.ts`, `tests/unit/components/search/view-toggle.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  type MapPin = { id: string; lat: number; lng: number; label: string; href: string; isDemo: boolean };
  function toMapPins(listings: Listing[]): MapPin[];  // skips listings without geo; label = compact price ("$425K", "$1.2M", "N/A")
  function resolveTileConfig(env: AppEnv): { url: string; attribution: string } | null;  // null hides map view
  ```
- `<ViewToggle view mapAvailable/>` renders `List` and `Map` buttons (`aria-pressed`) that set `view`. When the map is unavailable, the toggle is not rendered and `view=map` falls back to the list.
- `<SearchMap pins tile/>`:
  - MapLibre with a raster source from `tile.url` and the attribution control;
  - fits bounds to the pins;
  - markers are buttons labeled `{label}, {address}`;
  - clicking one opens a popup with price and address, a `DEMO` tag when demo, and a `View Details` link.
  - The map is shown in a 60vh container, with the current page's cards in a list beneath.
- [ ] **Step 1: Write failing tests:**
  - `toMapPins` skips a listing with `geo` undefined and never emits a 0,0 pin; the labels for 425000, 1_250_000 and null are `$425K`, `$1.3M` and `N/A`.
  - `resolveTileConfig`: development returns OSM; production without `MAP_TILE_URL` returns null; with `MAP_TILE_URL` set it returns that URL.
  - The ViewToggle `Map` button sets `view=map`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Add `maplibre-gl` and import its CSS in `SearchMap`.
- [ ] **Step 4:** Run (PASS). Manual: in `pnpm dev`, `/search?view=map` shows pins around Middle Tennessee.
- [ ] **Step 5: Commit** `feat(search): map view with openstreetmap tiles in development`.

### Task 9: City landing pages

**Files:**
- Create: `src/app/homes-for-sale/[city]/page.tsx`
- Modify: `src/components/layout/Footer.tsx` (add a "Service areas" list linking to all 17 city pages)
- Test: `tests/unit/app/city-page.test.ts`

**Interfaces:**
- Produces: `/homes-for-sale/{slug}` for each of the 17 markets. An unknown slug calls `notFound()`.
  - Content: H1 `Homes for Sale in {City}, TN`, the line `{County} County · Middle Tennessee`, an intro paragraph (a `<ToConfirm label="{City} introduction"/>` in development; omitted in production), the 12 newest listings for that city (via `search({ city, pageSize: 12 })`), and a `See all {City} homes` button → `/search?city={slug}`.
  - Metadata: title `Homes for Sale in {City}, TN | Punya Homes`.
- [ ] **Step 1: Write failing tests:**
  - `generateMetadata` for `franklin` gives the exact title;
  - the page module for `atlantis` calls `notFound` (mock `next/navigation`);
  - the footer renders 17 service-area links, including `/homes-for-sale/mount-juliet`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat: city landing pages and service area links`.

### Task 10: End-to-end tests and documentation

**Files:**
- Create: `tests/e2e/search.spec.ts`
- Modify: `playwright.config.ts` (`webServer` runs `pnpm db:up && pnpm db:seed && pnpm dev`), `docs/SETUP.md` (database steps), `CLAUDE.md` (commands), `ARCHITECTURE.md` (fix the "refuses to start" wording: public-mode failures warn and stay private; only `authorized_idx` misconfiguration refuses to start)

- [ ] **Step 1: Write e2e tests** (all 3 projects):
  - **Junk URL:** `/search?beds=abc&minPrice=900000&maxPrice=100000` ends at `/search?minPrice=100000&maxPrice=900000`, with a results count visible.
  - **Location filter:** typing `Franklin` in Location updates the URL to `q=Franklin` once, and every card shows `Franklin, TN`.
  - **Rapid typing:** typing `Mur`, waiting 100 ms, then typing `freesboro` gives the final URL `q=Murfreesboro`, and every card shows Murfreesboro (Review Focus 3).
  - **Back button:** set Beds `4+`, then Baths `3+`, then go back. The URL has `beds=4` without `baths`, and the Baths control shows `Any` (Review Focus 4).
  - **Empty results:** `/search?city=columbia&minPrice=5000000` shows `No homes match your search.` and `Clear all filters`.
  - **Sorting:** choosing `Lowest price` makes the first card's price ≤ the second card's.
  - **Pagination:** Next goes to `page=2` and different cards appear.
  - **Map:** `view=map` shows a `.maplibregl-map` element and at least one marker (desktop only).
  - **Phone:** the `Filters` button opens a dialog; selecting Beds `3+` updates `Show {n} homes`; tapping it closes the dialog with `beds=3` in the URL.
  - **Badges:** every card on `/search` has a DEMO badge.
  - **City page:** `/homes-for-sale/brentwood` has H1 `Homes for Sale in Brentwood, TN`.
  - **DB down:** documented as a manual check in SETUP.md (stop Docker → `/search` shows `We couldn't load homes right now.`; the homepage shows the featured empty state).
- [ ] **Step 2:** Run `pnpm test:e2e`. Expected: all pass. Fix failures in the owning task's code.
- [ ] **Step 3:** Update the docs listed above.
- [ ] **Step 4: Full verification:** `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm build && pnpm test:e2e`. Expected: all succeed.
- [ ] **Step 5: Commit** `test(e2e): search flows; docs: database setup`.

---

## Phase 2 exit (report to owner)

Run the app, check for errors, run all tests, and report what was completed and what remains. Next is Phase 3: property details pages (fixing the `View Details` 404s), inquiry forms, lead storage, and Mailpit. Wait for the owner's approval before writing the Phase 3 plan.
