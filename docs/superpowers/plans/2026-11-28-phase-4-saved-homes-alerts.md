# Phase 4: Saved Homes, Saved Searches, and Alerts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let visitors use favorites, saved searches and property alerts without accounts:
- **Saved homes:** a heart on every listing saves it on the visitor's device; `/saved` lists saved homes and offers "Send these to Punya".
- **Saved searches:** "Save this search" creates a lead and starts alerts **only after the visitor confirms by email**.
- **Manage links:** every alert email carries a secure link to manage searches, unsubscribe, or ask for their information to be deleted.

**Architecture:**
- **Saved homes:** browser storage only. A small client store (`useSyncExternalStore` over `localStorage`) feeds a `HeartButton` on cards and details pages, and a header count. `/saved` resolves the saved refs through a server action that goes through the listing service.
- **Saved searches:** live in Postgres (`AlertSubscriber`, `SavedSearch`).
- **Links:** confirmation, manage and unsubscribe links carry **signed tokens** (HMAC with `TOKEN_SIGNING_SECRET`, domain-separated). Nothing secret is stored, links in old emails keep working, and a per-subscriber `tokenVersion` can revoke them.
- **No changes on open:** every link that changes something opens a page with a button (POST server action), because email scanners pre-open links.
- **Alerts:** an alerts job compares current matches with each search's last-seen listing ids and queues alert emails through the existing outbox. Dev scripts trigger the job and add a demo listing, so alerts can be tested.

**Tech Stack:** Same as Phases 1–3. No new dependencies.

**Spec:** [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](../specs/2026-11-21-punya-homes-website-design.md) §4.2 (option A, chosen) and §5.8 ("Saved homes", "Saved searches and alerts", the owner's "Buyer accounts" mapping). Owner spec: [owner-website-spec-2026-11-21.md](../specs/owner-website-spec-2026-11-21.md) §6 (superseded by design §4.2) and §8. Rules: [CLAUDE.md](../../../CLAUDE.md).

## Global Constraints

- Everything in the Phase 1–3 Global Constraints still applies, including:
  - never log personal data;
  - never invent contact data;
  - DEMO labels wherever demo listings render;
  - no regex backslashes through `node -e` or heredocs.
- **No buyer accounts, passwords, or sign-in.** Saved homes never leave the device. The server receives only ids when the visitor sends them to Punya.
- **Alerts are opt-in and confirmed:**
  - A saved search sends **nothing** until its own confirmation link is clicked, and every new saved search needs its own confirmation. This stops anyone from signing someone else up.
  - Alert emails are transactional (matching homes plus manage and unsubscribe links). No marketing content.
  - No SMS.
- **Links never change anything just by being opened.** Every state change (confirm, unsubscribe, delete request, edits) is a POST from a page button or form, or the RFC 8058 one-click endpoint.
- **Token pages** (`/alerts/*`) set `referrer: "no-referrer"`. Invalid, tampered, expired or revoked tokens show the same friendly page and reveal nothing.
- **"Send me a link" never reveals** whether an email exists.
- **Exact copy:**
  - Heart button `aria-label`: `Save {address} to saved homes` / `Remove {address} from saved homes`, where address is `line1` or `this home` when the address is withheld.
  - Header link: `Saved homes` with the count.
  - `/saved` heading: `Saved homes`. Empty state: `You haven't saved any homes yet.` with a `Search homes` link.
  - Unavailable home: `This home is no longer available.`
  - Device notice on `/saved`: `Saved homes are kept on this device only.`
  - Save-search button: `Save this search`. Dialog title: `Get alerts for this search`.
  - Required consent checkbox: `Email me when new homes match this search`.
  - Save success: `Check your email to confirm your alerts. We sent a link to {masked email}.` (mask: first character, `***`, then `@domain`, e.g. `j***@example.com`).
  - Confirm page: heading `Confirm your home alerts`, button `Confirm alerts`, done `Your alerts are on.`
  - Invalid link: `This link is no longer valid.` with a `Request a new link` link to `/alerts/manage`.
  - Manage request success, always: `If that email has saved searches, we've sent a link to manage them.`
  - Unsubscribe one search: `You've been unsubscribed from "{search name}".` Unsubscribe all: `You've been unsubscribed from all home alerts.`
  - Delete request: `We've received your request to delete your information. You won't receive any more alerts, and Punya's team will complete the request.`
- **Frequencies:** `instant` ("As soon as new homes match"), `daily` ("Once a day"), `weekly` ("Once a week").
- **Limits:**
  - up to 100 saved homes per device;
  - up to 10 saved searches per subscriber;
  - up to 10 homes per alert email (plus "and N more" with a search link);
  - confirmation links expire after 72 hours;
  - manage and unsubscribe links do not expire (revocable via `tokenVersion`).
- **Absolute links in emails** use `SITE_URL`: new env, a URL. The default is `http://localhost:3000` in development; it is required when `NODE_ENV=production` (startup check).

## Review Focus

1. **Email scanners pre-open links.** A GET to a confirm, unsubscribe or manage URL never changes data; only the button POST does. Tests in Tasks 6 and 7.
2. **Signing someone else up.** Entering another person's email creates a lead, but sends them only a confirmation email, and no alerts ever arrive unless they confirm. "Send me a link" responds identically for unknown emails. Tests in Tasks 5 and 7.
3. **Bad links.** A tampered, expired (confirmation older than 72 h), wrong-type (a confirm token used on manage) or revoked (`tokenVersion` bumped) token shows `This link is no longer valid.` and leaks no data. Tests in Tasks 4, 6 and 7.
4. **The alerts job runs twice, or on edge states.**
   - Running the job twice in a row sends each new match once.
   - The first run after confirmation records a baseline and sends nothing.
   - Paused, unconfirmed, unsubscribed, deleted, or not-yet-due searches are never emailed.
   - A listing that disappears and reappears is not re-sent.

   Test in Task 8.
5. **Browser storage unavailable or corrupted** (private mode, blocked storage, bad JSON). Hearts still render and toggling shows no error but simply does not persist. A saved id whose listing disappeared shows `This home is no longer available.` with a `Remove` button. Tests in Tasks 1 and 2.

## File Structure

```
prisma/schema.prisma (+ migration)              # AlertSubscriber, SavedSearch, DataDeletionRequest; InquiryType SAVED_HOMES, ALERT_REQUEST; Inquiry.savedListings
src/lib/saved-homes-store.ts                    # client store over localStorage (pure + hook)
src/components/saved/{HeartButton,SavedCount,SavedHomesView}.tsx
src/app/saved/page.tsx, actions.ts              # /saved + getSavedListings server action
src/domain/inquiry.ts                           # (modify) kind "saved_homes"
src/server/leads/record-inquiry.ts              # (modify) SAVED_HOMES snapshots
src/server/alerts/tokens.ts                     # signed confirm / manage / unsubscribe tokens
src/server/alerts/save-search.ts                # one-transaction save
src/server/alerts/run-alerts.ts                 # alerts job (pure deps)
src/app/search/save-search-actions.ts           # saveSearch server action
src/components/search/SaveSearchDialog.tsx
src/app/alerts/confirm/[token]/page.tsx, src/app/alerts/manage/page.tsx, src/app/alerts/manage/[token]/page.tsx,
src/app/alerts/unsubscribe/[token]/page.tsx, src/app/alerts/actions.ts, src/app/alerts/unsubscribe/[token]/one-click/route.ts
src/server/email/templates.ts                   # (modify) verification, manage-link, alert emails; saved-homes agent email
src/server/email/email-provider.ts              # (modify) optional headers
src/server/leads/process-outbox.ts              # (modify) new event types
scripts/run-alerts.ts, scripts/add-demo-listing.ts
tests/unit/..., tests/integration/..., tests/e2e/saved-and-alerts.spec.ts
```

---

### Task 1: Saved-homes store and heart buttons

**Files:**
- Create: `src/lib/saved-homes-store.ts`, `src/components/saved/HeartButton.tsx`, `src/components/saved/SavedCount.tsx`
- Modify: `src/components/listings/ListingCard.tsx` (heart in the image corner), the details page header area (heart next to price), `src/components/layout/Header.tsx` (Saved homes link with count)
- Test: `tests/unit/lib/saved-homes-store.test.ts`, `tests/unit/components/saved/heart-button.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  const SAVED_HOMES_KEY = "punya.saved.v1";
  const SAVED_HOMES_MAX = 100;
  type SavedRef = { providerKey: string; listingId: string };
  // pure helpers (unit-tested without React):
  function parseSaved(raw: string | null): SavedRef[];            // tolerant: bad JSON / wrong shape → []; dedupes; caps at 100
  function toggleSaved(list: SavedRef[], ref: SavedRef): SavedRef[]; // add to front or remove; cap 100 (drop oldest)
  // client store:
  function useSavedHomes(): { saved: SavedRef[]; isSaved(ref: SavedRef): boolean; toggle(ref: SavedRef): void; remove(ref: SavedRef): void; persisted: boolean };
  // useSyncExternalStore; reads/writes localStorage inside try/catch; listens to the "storage" event for other tabs;
  // when storage throws, keeps an in-memory list for this page and sets persisted=false. Server snapshot: [].
  ```
- `<HeartButton listingRef address/>` (client): a button with `aria-pressed` and the exact `aria-label`s, a 44px target, and a filled/outline heart icon. It must not trigger the card's link, so it sits outside the `<a>` or stops propagation.
- `<SavedCount/>` (client): in the header, the link `Saved homes` → `/saved` with a count badge when > 0. It shows only an icon on narrow screens, with the visible text kept for screen readers.
- [ ] **Step 1: Write failing tests:**
  - `parseSaved("not json")` → `[]`; a wrong shape → `[]`; duplicates removed; 150 entries → 100.
  - `toggleSaved` adds to the front, removes when present, and drops the oldest at 101.
  - HeartButton: click → `aria-pressed="true"` and `localStorage[SAVED_HOMES_KEY]` contains the ref; click again → removed.
  - With `localStorage.setItem` throwing (spy), clicking toggles visually without throwing, and `persisted` is false.
  - A `storage` event from another tab updates the button.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Server-rendered cards render the heart in its unsaved state; the client hydrates the real state.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(saved): save homes on this device with heart buttons`.

### Task 2: `/saved` page

**Files:**
- Create: `src/app/saved/page.tsx`, `src/app/saved/actions.ts`, `src/components/saved/SavedHomesView.tsx`
- Test: `tests/unit/app/saved-actions.test.ts`, `tests/unit/components/saved/saved-homes-view.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  // "use server"
  type SavedLookup = { ref: SavedRef; listing: Listing | null };   // null → unavailable
  function getSavedListings(refs: unknown): Promise<SavedLookup[]>;
  // validates with Zod (array ≤ 100 of {providerKey,listingId} strings ≤ 100 chars); uses getListingService().getById;
  // a lookup error for one ref → that ref is unavailable (never throws); order preserved.
  ```
- `/saved` (server shell plus the client view): heading `Saved homes`; the device notice; loading state; empty state; a grid of `ListingCard`s; unavailable entries as a small card with the address-less text `This home is no longer available.` and a `Remove` button.
  - Metadata title: `Saved homes | Punya Homes`.
  - The page is `noindex` (already true site-wide in private mode; also set `robots: { index: false }` in metadata).
- [ ] **Step 1: Write failing tests:**
  - **Action:**
    - invalid input (not an array, 101 items, missing fields) → `[]`;
    - a known id → its listing; an unknown id → `listing: null`;
    - `getById` throwing for one ref → that ref is null and the others resolve;
    - production env with mock data → all null (demo filter).
  - **View** (mock the action):
    - empty storage → the empty state with the exact text;
    - 2 saved refs (1 unavailable) → 1 card and 1 `This home is no longer available.`;
    - `Remove` deletes it from storage.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(saved): saved homes page`.

### Task 3: "Send these to Punya"

**Files:**
- Modify: `prisma/schema.prisma` (+ migration `saved_homes_and_alert_requests`: `InquiryType` adds `SAVED_HOMES` and `ALERT_REQUEST`; `Inquiry.savedListings Json?`), `src/domain/inquiry.ts` (kind `saved_homes`), `src/server/leads/submission-key.ts`, `src/server/leads/record-inquiry.ts`, `src/app/inquiry/actions.ts`, `src/components/inquiry/InquiryForm.tsx`, `src/server/email/templates.ts`, `src/components/saved/SavedHomesView.tsx`
- Test: extend `tests/unit/domain/inquiry.test.ts`, `tests/unit/app/inquiry-action.test.ts`, `tests/integration/record-inquiry.test.ts`, `tests/unit/server/email/templates.test.ts`

**Interfaces:**
- Kind `saved_homes`:
  - fields: name, email/phone, optional message, and `savedListingIds` (comma-separated listing ids, 1–20 required);
  - validated in `validateInquiry` → `ValidatedInquiry.savedListingIds: string[]`;
  - kind → type `SAVED_HOMES`.
- The action resolves each id through the listing service (server-side; failures → `found:false`) and passes `savedListings: { listingId, found, snapshot }[]` to `recordInquiry`, which stores them in `Inquiry.savedListings`.
- The submission key includes the sorted ids.
- Activity: `Saved homes sent: N homes`.
- Agent email subject: `New saved homes list: {name}`, listing each home (MLS #, address, price, or `listing not found`).
- Visitor confirmation uses the generic success copy.
- `SavedHomesView` shows a `Send these to Punya` section (InquiryForm kind `saved_homes`, the hidden ids of available homes only) when at least one home is available. The submit label is `Send to Punya`.
- [ ] **Step 1: Write failing tests:**
  - validation: 0 ids → `errors.form`; 21 ids → `errors.form`;
  - the action passes server snapshots and ignores any posted price;
  - recordInquiry stores the `SAVED_HOMES` type with 3 snapshots and the activity text;
  - the template subject and list rows; the HTML is escaped.
- [ ] **Step 2:** Migrate (`pnpm db:migrate --name saved_homes_and_alert_requests`, then `pnpm exec prisma generate`), then run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm test` and `pnpm test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(saved): send saved homes to Punya`.

### Task 4: Alert schema and signed alert tokens

**Files:**
- Modify: `prisma/schema.prisma` (+ migration `alerts`), `src/server/config/env.ts` (`SITE_URL`), `src/server/config/access.ts` (require `SITE_URL` when `NODE_ENV=production`), `.env.example`
- Create: `src/server/alerts/tokens.ts`
- Test: `tests/unit/server/alerts/tokens.test.ts`, env and access tests (extend)

**Interfaces:**
- Schema:
  ```prisma
  enum AlertFrequency { INSTANT DAILY WEEKLY }
  model AlertSubscriber {
    id String @id @default(cuid())
    emailNormalized String @unique
    email String
    name String
    leadId String?
    tokenVersion Int @default(1)        // bump to revoke every manage/unsubscribe link
    unsubscribedAt DateTime?            // "unsubscribe from all"
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt
    searches SavedSearch[]
  }
  model SavedSearch {
    id String @id @default(cuid())
    subscriberId String
    subscriber AlertSubscriber @relation(fields: [subscriberId], references: [id])
    name String                         // ≤ 80 chars, defaults to a summary like "Franklin · 3+ beds · up to $600k"
    query String                        // canonical query string from toQueryString (Phase 2)
    frequency AlertFrequency
    confirmedAt DateTime?
    pausedAt DateTime?
    deletedAt DateTime?
    lastRunAt DateTime?
    seenListingIds Json @default("[]")  // listing ids already alerted or in the baseline
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt
    @@index([subscriberId])
  }
  model DataDeletionRequest {
    id String @id @default(cuid())
    subscriberId String?
    leadId String?
    source String                       // "alerts_manage"
    requestedAt DateTime @default(now())
    completedAt DateTime?
  }
  ```
- Tokens (server-only; HMAC-SHA256 with `getSigningSecret(env)`, domain-separated by prefix; base64url; constant-time compare):
  ```ts
  type AlertToken =
    | { kind: "confirm"; savedSearchId: string; expiresAt: number }     // 72 h
    | { kind: "manage"; subscriberId: string; version: number }
    | { kind: "unsubscribe"; savedSearchId: string; subscriberId: string; version: number };
  function signAlertToken(t: AlertToken, secret: string): string;
  function verifyAlertToken(token: string, expected: AlertToken["kind"], secret: string, now: Date): AlertToken | null;  // never throws
  function maskEmail(email: string): string;   // "jo@example.com" → "j***@example.com"
  function siteUrl(env: AppEnv, path: string): string;  // absolute URL from SITE_URL
  ```
- The caller checks `version === subscriber.tokenVersion` against the database.
- [ ] **Step 1: Write failing tests:**
  - **Round trip:** each kind round-trips.
  - **Rejections:**
    - a confirm token at 72 h + 1 s → null;
    - a confirm token verified as `manage` → null;
    - a flipped character in the payload or the signature → null;
    - a token signed with another secret → null;
    - garbage strings, empty string, 3-part strings → null without throwing.
  - **maskEmail:** cases including a one-character local part.
  - **siteUrl:** joins without double slashes.
  - **Env:**
    - `SITE_URL` must be a URL;
    - the development default is `http://localhost:3000`;
    - `assertStartupConfig` throws when `NODE_ENV=production` and `SITE_URL` is unset.
- [ ] **Step 2:** Migrate (`pnpm db:migrate --name alerts`, then `pnpm exec prisma generate`), then run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm test` and `pnpm test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(alerts): alert schema and signed alert links`.

### Task 5: Save this search

**Files:**
- Create: `src/server/alerts/save-search.ts`, `src/app/search/save-search-actions.ts`, `src/components/search/SaveSearchDialog.tsx`
- Modify: `src/app/search/page.tsx` (button next to the results header), `src/server/leads/process-outbox.ts` (new event type), `src/server/email/templates.ts` (confirmation email)
- Test: `tests/integration/save-search.test.ts`, `tests/unit/app/save-search-action.test.ts`, `tests/unit/components/search/save-search-dialog.test.tsx`, templates test (extend)

**Interfaces:**
- Produces:
  ```ts
  type SaveSearchInput = { name: string; email: string; emailNormalized: string; searchName: string; query: string;
    frequency: "INSTANT" | "DAILY" | "WEEKLY"; marketingConsent: boolean; submissionToken: string; ipHash: string | null };
  function saveSearch(db: PrismaClient, input: SaveSearchInput): Promise<{ savedSearchId: string; duplicate: boolean }
    | { limitReached: true }>;
  // ONE transaction:
  //   - idempotency via Inquiry.submissionToken (duplicate → return the existing search id);
  //   - lead: find by email or create;
  //   - Inquiry type ALERT_REQUEST, preferences { query, frequency };
  //   - Activity "Saved search: {searchName}";
  //   - ConsentRecords: "search_alerts" granted (version "search-alerts-v1") + marketing per choice;
  //   - AlertSubscriber upsert by emailNormalized (fill name; never overwrite email);
  //   - if the subscriber has ≥ 10 non-deleted searches → { limitReached: true }, nothing written;
  //   - SavedSearch (confirmedAt null);
  //   - OutboxEvents: "email.alert_confirmation" { savedSearchId }, "email.agent_notification" { inquiryId }, "crm.sync_inquiry".
  type SaveSearchState =
    | { status: "idle"; token: string }
    | { status: "error"; token: string; errors: Partial<Record<"name" | "email" | "searchName" | "frequency" | "consent" | "form", string>>; values: Record<string, string> }
    | { status: "success"; token: string; maskedEmail: string };
  // "use server"
  function submitSaveSearch(prev: SaveSearchState, formData: FormData): Promise<SaveSearchState>;
  // same protections as submitInquiry: honeypot, form token (3 s / 24 h, kept on error), validate, rate limit after validation,
  // never throws; query re-canonicalized server-side via parseSearchParams+toQueryString (never trusted raw); empty query allowed
  // ("all homes"). The email is required here. Success → the exact masked-email message; limit → "You already have 10 saved searches.
  // Remove one from the link in any alert email to add another."
  ```
- `SaveSearchDialog` (client):
  - the button `Save this search` opens a dialog `Get alerts for this search`, with the same focus-trap pattern as FilterSheet;
  - fields: Search name (prefilled summary), Name, Email, How often (3 options; default Daily), the required consent checkbox, the optional marketing checkbox, and the consent notice;
  - submit button `Save search`.
- Confirmation email:
  - subject `Confirm your home alerts — Punya Homes`;
  - body: the search name and summary, a `Confirm alerts` link to `siteUrl("/alerts/confirm/{token}")` with a 72 h token, the line `If you didn't ask for this, ignore this email — you won't get any alerts.`, and the brokerage block;
  - no unsubscribe link needed, since nothing is subscribed yet.
- [ ] **Step 1: Write failing tests:**
  - **Integration:**
    - the counts written (lead, inquiry `ALERT_REQUEST`, consents, subscriber, search `confirmedAt` null, 3 outbox events);
    - the same token twice → duplicate, counts unchanged;
    - the 11th search → `limitReached` with nothing written;
    - a second save for an existing subscriber creates a new unconfirmed search and does not touch the confirmed ones.
  - **Action:**
    - a tampered query `beds=abc&city=atlantis` is stored canonicalized as `""`;
    - missing consent → a field error `Please confirm you want email alerts.`;
    - success copy with the masked email;
    - DB failure → the "couldn't send" error, values and token kept.
  - **Dialog:** opens, traps focus, Escape closes, the consent checkbox is unchecked by default.
  - **Template:** the confirm link is absolute and contains `/alerts/confirm/`; the ignore line is present.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm test` and `pnpm test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(alerts): save a search with email confirmation`.

### Task 6: Confirmation page

**Files:**
- Create: `src/app/alerts/confirm/[token]/page.tsx`, `src/app/alerts/actions.ts` (`confirmAlerts`), `src/components/alerts/InvalidLink.tsx`
- Test: `tests/unit/app/alerts-confirm.test.tsx`, `tests/integration/alerts-confirm.test.ts`

**Interfaces:**
- **GET** `/alerts/confirm/[token]`:
  - verifies the token (kind `confirm`) and loads the search, and **changes nothing**;
  - invalid, expired, deleted, or the subscriber unsubscribed from all → `<InvalidLink/>`;
  - otherwise it shows the heading, the search name and summary, the frequency, and a form with the `Confirm alerts` button (hidden token);
  - an already confirmed search shows `Your alerts are on.` directly.
  - Metadata: `referrer: "no-referrer"`, `robots: { index: false }`.
- **POST** `confirmAlerts(formData)`:
  - re-verifies;
  - sets `confirmedAt` if null (idempotent);
  - sets the baseline `seenListingIds` to the current matching ids (up to 200) so the first alert sends only *new* homes;
  - re-renders `Your alerts are on.` with a `Manage your alerts` link (manage token for the subscriber).
- [ ] **Step 1: Write failing tests:**
  - a GET render with a valid token leaves `confirmedAt` null (integration: render the page module, then query the DB);
  - an expired token → the exact invalid copy;
  - POST sets `confirmedAt` and the baseline ids; a second POST changes nothing;
  - a token for a deleted search → invalid.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(alerts): confirm alerts with a button, not a link visit`.

### Task 7: Manage, unsubscribe, and delete-my-information

**Files:**
- Create: `src/app/alerts/manage/page.tsx`, `src/app/alerts/manage/[token]/page.tsx`, `src/app/alerts/unsubscribe/[token]/page.tsx`, `src/app/alerts/unsubscribe/[token]/one-click/route.ts`
- Modify: `src/app/alerts/actions.ts`, `src/server/email/templates.ts` (manage-link email), `src/server/leads/process-outbox.ts`
- Test: `tests/unit/app/alerts-manage.test.tsx`, `tests/integration/alerts-manage.test.ts`

**Interfaces:**
- **`/alerts/manage/[token]`** (kind `manage`, version must match):
  - lists non-deleted searches: name, summary, frequency, status (Waiting for confirmation / On / Paused);
  - per search: rename (≤ 80), change frequency, Pause/Resume, Delete (each a POST action re-verifying the token and checking the search belongs to the subscriber);
  - `Unsubscribe from all alerts`;
  - `Delete my information`, which needs a confirm checkbox `I understand this can't be undone`. It creates a DataDeletionRequest (subscriberId, leadId, source `alerts_manage`), marks all searches deleted, sets `unsubscribedAt`, bumps `tokenVersion` (so old links die) and shows the exact delete copy.
- **`/alerts/manage`** (no token):
  - an email field plus a token/honeypot/rate limit like the other forms;
  - always the exact neutral success copy;
  - if a subscriber exists and is not deleted → outbox `email.alert_manage_link` { subscriberId }, subject `Your Punya Homes alert settings`, with the manage link.
- **`/alerts/unsubscribe/[token]`** (kind `unsubscribe`): GET shows the search name and an `Unsubscribe` button; POST sets that search's `deletedAt` and shows the exact one-search copy plus a link to manage the rest.
- **`POST /alerts/unsubscribe/[token]/one-click`** (RFC 8058 `List-Unsubscribe=One-Click`): unsubscribes that search and returns 200 with no body. GET returns 405.
- [ ] **Step 1: Write failing tests:**
  - GETs of manage and unsubscribe change nothing;
  - a version mismatch → invalid;
  - a manage token for subscriber A cannot edit subscriber B's search (POST with B's search id → no change, invalid);
  - pause → the alerts job skips it (assert the flag);
  - delete-my-information: request row, searches deleted, `unsubscribedAt` set, `tokenVersion` incremented, and the old manage link is now invalid;
  - the neutral manage-request response is identical for known and unknown emails; only the known one enqueues an email;
  - one-click POST unsubscribes; GET → 405.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(alerts): manage, unsubscribe, and delete-my-information`.

### Task 8: Alerts job, alert email, and dev scripts

**Files:**
- Create: `src/server/alerts/run-alerts.ts`, `scripts/run-alerts.ts`, `scripts/add-demo-listing.ts`
- Modify: `src/server/email/email-provider.ts` (optional `headers`), `src/server/email/file-email.ts` (store headers), `src/server/email/templates.ts` (alert email), `src/server/leads/process-outbox.ts` (`email.search_alert`), `package.json` (`alerts:run`, `demo:add-listing`), `docs/SETUP.md`
- Test: `tests/integration/run-alerts.test.ts`, templates test (extend)

**Interfaces:**
- Produces:
  ```ts
  function runAlerts(deps: { db: PrismaClient; search: (criteria: SearchCriteria) => Promise<SearchResult>; now: Date })
    : Promise<{ checked: number; queued: number }>;
  ```
  - Due rule: confirmed, not paused, not deleted, subscriber not unsubscribed, and `lastRunAt` null or older than 0 (instant), 24 h (daily) or 7 days (weekly).
  - For each due search: run its canonical query (sort newest, first 200 results); `newIds = ids not in seenListingIds`.
  - If any: queue `email.search_alert` { savedSearchId, listingIds: newIds (up to 10 shown, total count kept) }. Then set `seenListingIds ∪= newIds` (capped at 1000, keeping the newest) and `lastRunAt = now`.
  - Each search is updated in its own transaction, together with its outbox insert, so running twice never double-queues.
- `EmailMessage.headers?: Record<string,string>`. The alert email sets `List-Unsubscribe: <{one-click url}>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. FileEmailProvider stores the headers in the JSON, and `/dev/mail/[id]` shows them.
- Alert email:
  - subject `New homes for your search: {search name}` (sanitized);
  - up to 10 homes (DEMO tag when demo, price, address, beds/baths/sqft, absolute details link), `and {n} more — see all` linking to `/search?{query}`;
  - `Manage your alerts` and `Unsubscribe from this search` links;
  - the brokerage block; the IDX disclaimer text when configured;
  - no marketing.
- `pnpm alerts:run`: runs the job once (pure modules + dotenv, like `outbox:run`), then processes the outbox.
- `pnpm demo:add-listing [--city slug]`: inserts one new fictional `DEMO-####` listing (next free number, generated with the Phase 1 generator rules, `listedAt` = today) so a saved search can see a new match. Development only: it refuses when `APP_MODE` is not development.
- [ ] **Step 1: Write failing integration tests:**
  - the first run after confirmation (baseline already set) with no new listings → 0 queued;
  - after inserting a matching listing → 1 queued, containing that id;
  - an immediate second run → 0 queued (and a daily search isn't due);
  - paused, unconfirmed, deleted and unsubscribed-subscriber searches → never queued;
  - a listing removed then re-added is not re-sent;
  - the template has both List-Unsubscribe headers, absolute links, the DEMO tag and no marketing words.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Document in SETUP.md:
  - the scripts;
  - that production scheduling of `alerts:run` depends on the host (decision D1);
  - that alert emails stay off in production until the email provider decision (D3).
- [ ] **Step 4:** Run `pnpm test` and `pnpm test:db`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(alerts): alerts job, alert emails, and dev scripts`.

### Task 9: End-to-end tests and documentation

**Files:**
- Create: `tests/e2e/saved-and-alerts.spec.ts`
- Modify: `docs/SETUP.md`, `CLAUDE.md` (commands), `.env.example`

- [ ] **Step 1: Write e2e tests** (all projects unless noted):
  - **Saved homes:**
    - heart a homepage card → the header shows `Saved homes` with 1;
    - `/saved` shows that home;
    - reloading keeps it;
    - removing it shows the empty state.
  - **Unavailable home:** seed localStorage with `demo-9999` → `This home is no longer available.` with `Remove`.
  - **Send these to Punya (desktop):** save 2 homes → `/saved` → send (wait ≥ 3.2 s) → the success copy → `/dev/mail` shows `New saved homes list:` for the unique name.
  - **Save search (desktop):**
    1. `/search?city=franklin` → `Save this search`, fill the form (unique email), and save → the masked-email message.
    2. `/dev/mail` has `Confirm your home alerts`. Open it, read the confirm URL from the stored JSON (or the page), and visit it.
    3. The page shows the `Confirm alerts` button (not yet confirmed).
    4. Click it → `Your alerts are on.`
  - **Alerts:**
    1. With that search confirmed, run `pnpm demo:add-listing --city franklin` and then `pnpm alerts:run` (`child_process.execSync` from the test).
    2. `/dev/mail` shows `New homes for your search:`, and its stored JSON has a `List-Unsubscribe` header.
    3. Running `pnpm alerts:run` again adds no second alert.
  - **Unsubscribe:** open the unsubscribe link from that alert → click `Unsubscribe` → the exact copy. Run `alerts:run` after adding another matching listing → no new alert.
  - **Bad link:** `/alerts/confirm/garbage` → `This link is no longer valid.`
  - **Neutral response:** `/alerts/manage` with an unknown email → the exact neutral copy.
- [ ] **Step 2:** Run `pnpm test:e2e` (DB up; dev server stopped first; the Playwright webServer has `AGENT_NOTIFICATION_EMAIL`). Expected: all pass. Fix failures in the owning task's code.
- [ ] **Step 3: Docs:** in SETUP.md, cover saved homes (device-only), the alerts flow, `alerts:run` / `demo:add-listing`, `SITE_URL`, and the hosted-demo table (add `SITE_URL`). Update CLAUDE.md commands and `.env.example`.
- [ ] **Step 4: Full verification** (stop the dev server first): `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm build`, then remove `.next/dev`, then `pnpm test:e2e`. Expected: all succeed.
- [ ] **Step 5: Commit** `test(e2e): saved homes and alerts flows; docs`.

---

## Phase 4 exit (report to owner)

Run the app, check for errors, run all tests, and report what was completed and what remains. Phase 5 covers the mortgage calculator, the About Punya page, the Buy a Home guide, and the legal placeholder pages. When the phase is merged, push `main` to GitHub (`git push`). Wait for the owner's approval before writing the Phase 5 plan.
