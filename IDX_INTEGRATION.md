# Punya Homes — IDX Integration

> **Superseded where it conflicts:** the approved design in [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](docs/superpowers/specs/2026-11-21-punya-homes-website-design.md) is authoritative (no buyer accounts, `PROPERTY_DATA_PROVIDER`, 120 demo listings, phases in its §5.14).

> **No IDX authorization exists yet.** This document describes the abstraction we are building now and lists exactly what must be supplied once a Realtracs-approved IDX provider has been selected and an agreement signed. Nothing here describes any real vendor's API.

## 1. Principles

1. Only authorized data: an approved Realtracs IDX vendor or Realtracs-provided option, under a signed agreement.
2. No scraping, ever.
3. No fabricated endpoints, auth flows, or response formats. Adapters are written **only** from the selected vendor's actual documentation.
4. Display rules (attribution, disclaimers, refresh, caching, field restrictions, opt-outs) are **configuration**, filled in from the actual IDX agreement and Realtracs rules.
5. Integration is "complete" only after it has been tested against the real provider and reviewed against the agreement.

## 2. The provider interface

`src/server/listings/provider.ts` (server-only):

```ts
interface ProviderCapabilities {
  kind: 'api' | 'widget';
  supportsMapSearch: boolean;
  supportsFeatured: boolean;
  supportsStatusLookup: boolean;
  supportsSavedSearchSync: boolean;   // some vendors manage saved searches themselves
  maxPageSize?: number;
}

interface PropertyDataProvider {
  readonly key: string;                // 'mock', '<vendor>-api', '<vendor>-widget'
  readonly capabilities: ProviderCapabilities;

  searchProperties(criteria: SearchCriteria): Promise<SearchResult>;   // { listings, total, page }
  getPropertyById(listingId: string): Promise<Listing | null>;
  getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]>;
  getPropertyImages(listingId: string): Promise<ListingMedia[]>;
  getListingStatus(listingId: string): Promise<ListingStatus>;
  getAvailableFilters(): Promise<FilterOptions>;                       // cities, types, ranges

  // widget-kind providers only:
  getWidgetConfig?(context: WidgetContext): WidgetEmbedConfig;
}
```

- A **factory** (`factory.ts`) reads `PROPERTY_DATA_PROVIDER` (+ `IDX_INTEGRATION_KIND`) and returns the right implementation.
- The **listing service** wraps the provider with caching (if allowed), opt-out filtering, field-restriction enforcement, and attribution injection, so these rules apply no matter which provider is active.
- UI components receive only `domain` types and never import a provider.

## 3. Implementations

### 3.1 `MockPropertyProvider` (built now)

- Reads `DemoListing` rows seeded from `prisma/seed/` (120 fictional listings spread across the target markets; in-memory in Phase 1).
- Fictional street names, clearly marked; city-level real place names; coordinates are approximate, randomized within each city.
- Images are locally generated placeholder graphics (no real or stock photos).
- Every result has `isDemo: true`. Attribution reads "Demo data — fictional listing, not an MLS record."
- It implements real filtering, sorting, and pagination, so the UI and contract tests are meaningful.
- Optional simulated latency and errors (`MOCK_LATENCY_MS`, `MOCK_FAILURE_RATE`) to test loading and error states, simulating an IDX connection.
- Can also simulate **widget mode** (`MOCK_WIDGET_MODE=true`) with a local placeholder embed, so the widget layout path gets tested before a vendor exists.

### 3.2 `ApiIdxProvider` (skeleton only until authorization)

- A directory with a class that implements the interface and throws `NotConfiguredError` from each method.
- A mapping layer (`mapper.ts`) with TODOs. The vendor response schema is defined **from the vendor's docs**, as a Zod schema, after selection.
- Contract tests run against it once configured, using a sandbox or test credentials if the vendor offers them.

### 3.3 `WidgetIdxProvider` (skeleton only until authorization)

For vendors that deliver hosted search or detail widgets instead of raw data.

- `getWidgetConfig()` returns the embed parameters (script URL, container ID, options) from config.
- Search and detail routes render `<IdxWidgetEmbed/>` inside the Punya Homes layout.
- CSP allow-lists only the vendor origins named in its documentation.
- Featured listings, favorites, and saved searches may be delegated to the vendor, depending on what it supports. The capability flags drive what our UI shows.
- Lead capture: our own forms stay available on every page. If the vendor captures leads in its widget, we use its documented webhook or export to sync leads into our CRM layer (to be confirmed).

## 4. Configuration to supply after authorization

These are left **blank** in development. In production mode, the app refuses to start if any required value is missing.

### 4.1 Provider selection and credentials (secrets: server env only)

| Setting | Example name | Required | Source |
|---|---|---|---|
| Provider type | `PROPERTY_DATA_PROVIDER=authorized_idx` + `IDX_INTEGRATION_KIND` + `IDX_AUTHORIZATION_CONFIRMED=true` | Yes | Our choice after vendor selection |
| Vendor base URL / endpoint | `IDX_API_BASE_URL` | API kind | Vendor docs |
| Credentials (key, client ID/secret, token) | `IDX_API_KEY` / `IDX_CLIENT_ID` / `IDX_CLIENT_SECRET` | API kind | Vendor account |
| Auth method | (code, per vendor docs) | API kind | Vendor docs |
| Widget script URL / account ID | `IDX_WIDGET_SCRIPT_URL`, `IDX_WIDGET_ACCOUNT_ID` | Widget kind | Vendor account |
| Allowed vendor origins (CSP) | `IDX_ALLOWED_ORIGINS` | Widget kind | Vendor docs |
| Webhook secret (if vendor pushes updates or leads) | `IDX_WEBHOOK_SECRET` | If used | Vendor account |
| Approved domain(s) | `IDX_APPROVED_DOMAINS` | Usually | IDX agreement |

### 4.2 Display and compliance rules (from the IDX agreement and Realtracs rules)

| Rule | Config key | Notes |
|---|---|---|
| IDX disclaimer text | `idx.disclaimerText` | Exact text from the agreement or Realtracs |
| Where the disclaimer must appear | `idx.disclaimerPlacement` | e.g. search results, detail page, footer |
| Listing-brokerage attribution format | `idx.attribution.template` | e.g. "Listing courtesy of {office}"; whether the agent name is required; font-size rules |
| MLS/IDX logo or icon | `idx.attribution.logoUrl`, `idx.logoRequired` | Use only the supplied asset |
| "Last updated" display | `idx.showLastUpdated`, format | Many IDX rules require it |
| Data refresh interval | `idx.refreshIntervalMinutes` | Max staleness allowed |
| Caching / retention limits | `idx.cache.allowed`, `idx.cache.ttlMinutes`, `idx.retentionDays` | Disable caching if not allowed |
| Statuses allowed for display | `idx.allowedStatuses` | e.g. active, pending; are closed or sold allowed? |
| Restricted or excluded fields | `idx.hiddenFields` | e.g. owner info, private remarks |
| Address display opt-out handling | `idx.respectAddressOptOut` | Seller may withhold the address |
| Seller IDX opt-out | Handled by feed exclusion; verify | Confirm the vendor already filters these |
| Max results per search | `idx.maxResults` | Some rules limit result counts |
| Registration-wall limits | `idx.registration.*` | Rules on forcing sign-up to view listings |
| Comment or AVM restrictions | `idx.allowComments`, `idx.allowAvm` | Default off |
| Own-listing vs. other-broker display differences | `idx.ownListingRules` | If any |

### 4.3 Code that must be written after authorization

1. A vendor-specific Zod response schema and mapper, written from the vendor docs.
2. Auth and token handling per the vendor docs.
3. Pagination, rate-limit, and back-off handling per vendor limits.
4. A webhook receiver (if the vendor provides one) with signature verification.
5. A scheduled refresh job (if caching is allowed) that honors the refresh and retention rules.
6. CSP and allowed-origin updates (widget kind).
7. Passing contract tests against vendor sandbox or test data.

## 5. Go-live steps for IDX

1. Broker approves the IDX vendor and the site plan.
2. Sign the vendor and Realtracs IDX agreements. Save copies outside the repo; record the key terms in config.
3. Fill in the §4.1 secrets in the hosting provider's secret store (never in Git).
4. Fill in the §4.2 rules from the agreement. Have the broker review them.
5. Implement the §4.3 adapter code from vendor docs. Run the contract tests.
6. Run in `APP_MODE=production` with `PUBLIC_ACCESS=private` on staging. Verify attribution, disclaimers, statuses, opt-outs, and refresh behavior on real data.
7. Confirm demo listings are unreachable (`isDemo` never appears in production results).
8. Get broker sign-off, then complete the launch gate in [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md).

## 6. Open questions for vendors (ask during selection)

- Is the product API-based, widget-based, or both? Is there a sandbox?
- Does it already exclude seller opt-outs and restricted fields?
- What caching and retention are permitted? What refresh frequency is required?
- Does it provide its own lead capture, saved searches, or alerts, and can those sync to our database or CRM?
- Can it run on a custom domain? Are there SEO restrictions (indexable listing pages)?
- What does it cost (setup, monthly, per-listing)? **No purchase without approval.**
