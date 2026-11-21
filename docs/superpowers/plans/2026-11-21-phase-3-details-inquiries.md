# Phase 3: Property Details and Inquiry Forms — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every listing gets a details page with a gallery, facts, attribution, an "Interested in This Home?" panel and similar homes. Visitors can send showing requests, questions, messages and consultation requests. Each one is validated, protected from spam, stored as a lead in Postgres, and followed by notification emails, with no lead ever lost.

**Architecture:**
- **Details pages:** server-rendered at `/homes/[id]/[slug]`, using the listing service only. Similar homes are computed provider-agnostically in the listing service.
- **Inquiries:** one server action validates input (Zod), checks a signed form token (minimum fill time plus idempotency), a honeypot and a rate limit. It then writes Lead + Inquiry (+ ShowingRequest) + Activity + ConsentRecord + OutboxEvents in **one transaction**.
- **After the response:** `after()` runs the outbox processor, which sends emails through an `EmailProvider` and syncs through a `CrmProvider`. In development, emails are written to files and viewed at `/dev/mail`, because Mailpit needs Docker, which this machine cannot run.

**Tech Stack:** Same as Phases 1–2. No new runtime dependencies, unless the HMAC and crypto helpers need one (use Node `crypto`).

**Spec:** [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](../specs/2026-11-21-punya-homes-website-design.md) §5.7, §5.8 (forms; saved searches and alerts are Phase 4), §5.5 (`/contact` row), §5.13. Owner copy: [owner-website-spec-2026-11-21.md](../specs/owner-website-spec-2026-11-21.md) §4, §5, §9.

## Global Constraints

- Everything in the Phase 1 and Phase 2 Global Constraints still applies.
- **Exact copy:**
  - Panel heading: `Interested in This Home?`
  - Panel text: `Contact Punya Nepal for more information or to request a private showing.`
  - Panel buttons: `Schedule a Showing`, `Ask a Question`, `Call Punya`, `Send a Message`
  - Showing success: `Your showing request has been received. Punya will contact you to confirm availability.`
  - Other success: `Thank you — your message has been sent. Punya will get back to you soon.`
- Never say or imply Punya is the listing agent. Listing-agent wording appears only if the listing's attribution data names Punya; with mock data it never does.
- `Call Punya` and every phone or email link render only when the setting is present. Never invent contact data.
- **Lead statuses (owner):** `NEW, CONTACTED, QUALIFIED, SHOWING_REQUESTED, ACTIVELY_SEARCHING, UNDER_CONTRACT, CLOSED, INACTIVE`.
- **Showing statuses:** `REQUESTED, CONTACTED, SCHEDULED, COMPLETED, CANCELLED, DECLINED`.
- **Consent:**
  - A notice is shown on every form, with version `contact-notice-v1`.
  - Marketing email is a separate, **unchecked**, optional box, with version `marketing-email-v1`.
  - No SMS anywhere.
  - Every submission stores `ConsentRecord`s.
- **Personal data:** never logged (log ids only). IPs are stored only as an HMAC hash.
- **Dates:** "today" means today in `America/Chicago`.
- **Shell edits:** never put regex backslashes inside `node -e` / heredoc one-liners. Edit files with the editor tools; Phase 2 lost `\s` this way.

## Review Focus

1. **Double submit or refresh-resubmit.** Submitting the same form twice (double click, browser resubmit) creates **one** inquiry, and the second attempt still shows success. Test: Task 4 (idempotency) and Task 8.
2. **Email or database failure during submission.** If email sending fails, the lead is still stored and the email is retried. If the database is down, the visitor sees `We couldn't send your message. Please try again in a moment.`, every typed value is kept, and nothing is half-written. Tests: Tasks 4, 7 and 8.
3. **A listing that disappears or is tampered with.** A showing request for a listing id that no longer exists, or an altered hidden field, is still stored as a lead (never lost), flagged `listingFound: false`, and never trusts client-supplied price or address. Test: Task 8.
4. **Messy phone and date input.** `(615) 555-0100`, `615.555.0100` and `+1 615 555 0100` normalize to `+16155550100`. Invalid phones show a field error. A date in the past or more than 90 days out (Chicago time) shows a field error, including around midnight. Test: Task 5.
5. **Bots.** A filled honeypot or a submission under 3 seconds after render looks successful to the bot but stores nothing and sends nothing. The rate limit (5 per 10 min per IP) returns a friendly error without losing typed values. Tests: Tasks 6 and 8.

## File Structure

```
prisma/schema.prisma (+ migration)          # Lead, Inquiry, ShowingRequest, Activity, ConsentRecord, OutboxEvent
src/domain/format.ts                        # (modify) listingPath → /homes/{id}/{slug}
src/domain/inquiry.ts                       # Zod schemas, phone/date helpers (pure)
src/server/security/form-token.ts           # issue/verify signed form tokens
src/server/security/rate-limit.ts           # in-memory limiter
src/server/security/ip.ts                   # client IP + HMAC hash
src/server/leads/record-inquiry.ts          # one-transaction write (dedupe, idempotency, outbox)
src/server/leads/outbox.ts                  # processOutbox + handlers
src/server/crm/{crm-provider,local-crm}.ts  # CrmProvider + LocalCrmProvider
src/server/email/{email-provider,file-email,templates}.ts
src/server/listings/listing-service.ts      # (modify) getSimilar
src/app/homes/[id]/page.tsx                 # redirect to canonical slug
src/app/homes/[id]/[slug]/page.tsx, not-found.tsx
src/app/inquiry/actions.ts                  # submitInquiry server action
src/app/contact/page.tsx                    # (replace stub) contact + consultation forms
src/app/dev/mail/page.tsx, [id]/page.tsx    # development email viewer
src/components/listing-detail/{ListingGallery,FactsGrid,DetailSections,ContactPanel,MobileContactBar,SimilarHomes}.tsx
src/components/inquiry/{InquiryForm,ConsentNotice,FormTabs}.tsx
scripts/process-outbox.ts                   # manual outbox run (pnpm outbox:run)
tests/unit/..., tests/integration/..., tests/e2e/details-inquiry.spec.ts
```

---

### Task 1: Listing URLs and the details page (facts and sections)

**Files:**
- Modify: `src/domain/format.ts` (`listingPath`), `tests/unit/domain/format.test.ts`
- Create: `src/app/homes/[id]/page.tsx`, `src/app/homes/[id]/[slug]/page.tsx`, `src/app/homes/[id]/[slug]/not-found.tsx`, `src/components/listing-detail/{FactsGrid,DetailSections}.tsx`
- Test: `tests/unit/components/listing-detail/facts-sections.test.tsx`, `tests/unit/app/listing-page.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  function listingPath(l: Listing): string;   // "/homes/demo-0001/123-lanternbrook-way-franklin"
                                              // id = encodeURIComponent(ref.listingId); slug omits a withheld address
  function listingSlug(l: Listing): string;   // "123-lanternbrook-way-franklin"
  ```
- Routes:
  - `/homes/[id]`: looks the listing up and redirects (307) to the canonical path, or calls `notFound()`.
  - `/homes/[id]/[slug]`: if the slug differs from `listingSlug`, redirect to the canonical path. Unknown id → `not-found.tsx` with `This home is no longer available.` and a `Search homes` link. Metadata title: `{line1 or "Home"}, {City}, TN | Punya Homes`.
- Page layout:
  - **Main column:** gallery slot (Task 2), then price, status and DEMO badges, address, then `<FactsGrid/>`, then `<DetailSections/>`.
  - **Right column (lg+):** the contact panel slot (Task 9).
- `<FactsGrid listing/>` shows only the facts that exist, as label/value pairs: Price, Bedrooms, Bathrooms, Square feet, Lot size (`0.25 acres`), Year built, Property type, Status, Days on market.
- `<DetailSections listing/>` renders each section only when its data exists:
  - About this home (description)
  - Interior features
  - Exterior features
  - Parking
  - Heating & cooling
  - HOA (`$X / month`)
  - Property taxes (`$X / year (estimate from listing data)`)
  - Schools
  - Listing details: MLS # and last updated
  - Listing attribution: `Listing courtesy of {listingOfficeName}` when present, plus `attribution.sourceName`, always
  - An `Estimate payment` link to `/mortgage-calculator?price={price}` (only when price > 0)
- [ ] **Step 1: Write failing tests:**
  - **listingPath:** `/homes/demo-0001/123-lanternbrook-way-franklin`; withheld address → `/homes/demo-0002/mount-juliet`; an id with a slash is encoded.
  - **FactsGrid** for land: no Bedrooms or Bathrooms rows; text never matches `/NaN|null|undefined/`.
  - **DetailSections:**
    - no `Schools` heading when schools are undefined;
    - attribution text present;
    - `MLS #DEMO-0001` shown;
    - no "Listing courtesy of" when `listingOfficeName` is undefined.
  - **Page module** (mock `getListingService` and `next/navigation`):
    - a wrong slug calls `redirect` to the canonical path;
    - an unknown id calls `notFound`;
    - the canonical slug renders an h1 equal to the street address.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Update the Phase 1/2 tests that assert the old `listingPath` format.
- [ ] **Step 4:** Run `pnpm test`. Expected: PASS. Manual: `pnpm dev` → click a homepage card → the details page renders.
- [ ] **Step 5: Commit** `feat(details): listing details page with facts and sections`.

### Task 2: Image gallery

**Files:**
- Create: `src/components/listing-detail/ListingGallery.tsx` (client)
- Test: `tests/unit/components/listing-detail/gallery.test.tsx`

**Interfaces:**
- Produces `<ListingGallery media title/>`:
  - **Layout:** a main image (first media) and up to 4 thumbnails on `md+`. On mobile, a horizontal scroll-snap strip of all images.
  - **Opening the viewer:** the `View all {n} photos` button (and clicking any image) opens a full-screen viewer.
  - **Viewer:** `role="dialog"` with `aria-label="{title} photos"`. Previous/Next buttons plus ←/→ keys, a counter `{i} / {n}`, `Close` and Escape. Focus returns to the opener.
  - **Empty media:** renders `No photos available` with no buttons.
  - Images use `ListingImage` with their own alt text.
- [ ] **Step 1: Write failing tests:**
  - With 5 media: opening shows `1 / 5`; ArrowRight gives `2 / 5`; Previous from 1 wraps to `5 / 5`; Escape closes and focus is back on the `View all 5 photos` button.
  - With 0 media: shows `No photos available`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Lock body scroll while open and trap focus, as `FilterSheet` does.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(details): image gallery with full-screen viewer`.

### Task 3: Similar homes

**Files:**
- Modify: `src/server/listings/listing-service.ts`
- Create: `src/components/listing-detail/SimilarHomes.tsx`
- Test: `tests/unit/server/listings/similar.test.ts`

**Interfaces:**
- Produces `ListingService.getSimilar(listing: Listing, limit?: number): Promise<Listing[]>` (default 6).
  - **Pass 1:** `search({ city, propertyTypes:[type], minPrice: 0.8p, maxPrice: 1.2p, minBeds: beds-1 when beds ≥ 2, pageSize: 20 })`.
  - **Pass 2:** the same without `propertyTypes`.
  - **Pass 3:** the same county's other markets (via `MARKETS`), searching each city with the price band.
  - Results are de-duplicated, exclude the listing itself, keep the pass order, and are cut to `limit`.
  - When price is null, the price band is skipped.
  - The production demo filter applies (it goes through `search`).
- `<SimilarHomes listings/>`: heading `Similar homes`; renders nothing when the list is empty; grid of `ListingCard`.
- [ ] **Step 1: Write failing tests** with a `StaticDemoListingSource` service:
  - never includes the listing itself;
  - ≤ 6 results;
  - the first results share the city;
  - when they exist, all within ±20% price;
  - a listing in a market with few listings still gets results from the same county;
  - a null-price listing still returns same-city results.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Render `SimilarHomes` at the bottom of the details page.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(details): similar homes`.

### Task 4: Lead storage schema and the one-transaction write

**Files:**
- Modify: `prisma/schema.prisma` (+ migration `leads_and_outbox`)
- Create: `src/server/leads/record-inquiry.ts`
- Test: `tests/integration/record-inquiry.test.ts`

**Interfaces:**
- Schema:
  ```prisma
  enum LeadStatus    { NEW CONTACTED QUALIFIED SHOWING_REQUESTED ACTIVELY_SEARCHING UNDER_CONTRACT CLOSED INACTIVE }
  enum InquiryType   { CONTACT PROPERTY_INFO QUESTION SHOWING_REQUEST CONSULTATION }
  enum ShowingStatus { REQUESTED CONTACTED SCHEDULED COMPLETED CANCELLED DECLINED }
  enum OutboxStatus  { PENDING DONE FAILED }

  model Lead {
    id String @id @default(cuid())
    name String
    email String?
    emailNormalized String? @unique
    phone String?
    phoneNormalized String?
    status LeadStatus @default(NEW)
    source String                     // "website"
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt
    inquiries Inquiry[]
    activities Activity[]
    consents ConsentRecord[]
    @@index([phoneNormalized])
  }
  model Inquiry {
    id String @id @default(cuid())
    leadId String
    lead Lead @relation(fields: [leadId], references: [id])
    type InquiryType
    message String?
    listingProviderKey String?
    listingId String?
    listingFound Boolean?
    listingSnapshot Json?             // server-looked-up { mlsId, line1, city, postalCode, price } — never client-supplied
    preferences Json?                 // consultation: { location, minPrice, maxPrice, beds, baths }
    submissionToken String @unique    // idempotency
    createdAt DateTime @default(now())
    showing ShowingRequest?
  }
  model ShowingRequest {
    id String @id @default(cuid())
    inquiryId String @unique
    inquiry Inquiry @relation(fields: [inquiryId], references: [id])
    preferredDate String              // YYYY-MM-DD (America/Chicago)
    preferredTime String              // "morning" | "afternoon" | "evening" | "HH:MM"
    status ShowingStatus @default(REQUESTED)
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt
  }
  model Activity { id String @id @default(cuid()); leadId String; lead Lead @relation(fields: [leadId], references: [id]); kind String; summary String; createdAt DateTime @default(now()) }
  model ConsentRecord { id String @id @default(cuid()); leadId String; lead Lead @relation(fields: [leadId], references: [id]); kind String; granted Boolean; textVersion String; ipHash String?; createdAt DateTime @default(now()); withdrawnAt DateTime? }
  model OutboxEvent {
    id String @id @default(cuid())
    type String                       // "email.agent_notification" | "email.visitor_confirmation" | "crm.sync_inquiry"
    payload Json                      // { inquiryId } only — no personal data
    status OutboxStatus @default(PENDING)
    attempts Int @default(0)
    lastError String?
    nextAttemptAt DateTime @default(now())
    createdAt DateTime @default(now())
    processedAt DateTime?
    @@index([status, nextAttemptAt])
  }
  ```
- Produces:
  ```ts
  type InquiryRecordInput = ValidatedInquiry & {       // ValidatedInquiry from Task 5
    submissionToken: string;
    ipHash: string | null;
    listing: { providerKey: string; listingId: string; found: boolean; snapshot: ListingSnapshot | null } | null;
  };
  type ListingSnapshot = { mlsId: string | null; line1: string | null; city: string; postalCode: string; price: number | null };
  function recordInquiry(db: PrismaClient, input: InquiryRecordInput): Promise<{ inquiryId: string; leadId: string; duplicate: boolean }>;
  ```
- Kind → type mapping: `contact → CONTACT`, `property_info → PROPERTY_INFO`, `question → QUESTION`, `showing → SHOWING_REQUEST`, `consultation → CONSULTATION`.
- Rules (all in one `$transaction`):
  1. If an inquiry with this `submissionToken` exists, return `{ duplicate: true }` with its ids and write nothing.
  2. **Find the lead:** by `emailNormalized` if an email is given, otherwise by `phoneNormalized`, otherwise create one. On a match, fill in missing name, phone or email, but never overwrite existing values.
  3. Create the Inquiry (+ ShowingRequest for `SHOWING_REQUEST`).
  4. **Status:** if the lead is `NEW` and the type is `SHOWING_REQUEST`, set `SHOWING_REQUESTED`.
  5. **Activity:** for example `Showing request: DEMO-0001 on 2026-11-28 (afternoon)`, or `Question about DEMO-0001`, or `Message received`.
  6. **ConsentRecords:** `contact_request` (granted, `contact-notice-v1`) always; `marketing_email` with `granted = marketingConsent` (`marketing-email-v1`).
  7. **OutboxEvents:** `crm.sync_inquiry` and `email.agent_notification` always; `email.visitor_confirmation` only when the lead gave an email.
  - A unique-constraint race on `submissionToken` is caught and treated as a duplicate.
- [ ] **Step 1: Write failing integration tests** (truncate the lead tables before each):
  - A showing request creates 1 lead (`SHOWING_REQUESTED`), 1 inquiry, 1 showing (`REQUESTED`), 1 activity, 2 consents, 3 outbox events.
  - Same token twice → second returns `duplicate: true`; counts unchanged.
  - Two inquiries with the same email in different case and spacing → 1 lead, 2 inquiries; an existing phone is not overwritten.
  - Phone-only inquiry → no `email.visitor_confirmation` event.
  - A lead already `CONTACTED` stays `CONTACTED` after a showing request.
  - `listing.found=false` stores `listingFound=false` and a null snapshot.
  - Forcing a failure mid-transaction (mock `activity.create` to throw) leaves 0 rows in every table.
- [ ] **Step 2:** `pnpm db:migrate --name leads_and_outbox`, then `pnpm test:db`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `pnpm test:db` and `pnpm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(leads): lead, inquiry, consent, and outbox storage`.

### Task 5: Inquiry validation (pure)

**Files:**
- Create: `src/domain/inquiry.ts`
- Test: `tests/unit/domain/inquiry.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type InquiryKind = "contact" | "property_info" | "question" | "showing" | "consultation";
  type ValidatedInquiry = {
    kind: InquiryKind; name: string; email: string | null; emailNormalized: string | null;
    phone: string | null; phoneNormalized: string | null; message: string | null; marketingConsent: boolean;
    listingId: string | null;                                    // required for showing, property_info
    showing?: { preferredDate: string; preferredTime: string };  // kind === "showing"
    preferences?: { location?: string; minPrice?: number; maxPrice?: number; beds?: number; baths?: number }; // consultation
  };
  type FieldErrors = Partial<Record<"name" | "email" | "phone" | "message" | "preferredDate" | "preferredTime" | "specificTime" | "contact" | "form", string>>;
  function validateInquiry(form: Record<string, string>, now: Date): { ok: true; value: ValidatedInquiry } | { ok: false; errors: FieldErrors };
  function normalizePhone(input: string): string | null;          // US only → "+1XXXXXXXXXX"; null if invalid
  function normalizeEmail(input: string): string;                 // trim + lowercase
  function todayInChicago(now: Date): string;                     // "YYYY-MM-DD"
  const CONTACT_NOTICE_VERSION = "contact-notice-v1";
  const MARKETING_CONSENT_VERSION = "marketing-email-v1";
  ```
- Rules:
  - **Name:** required, 1–100 characters after trim.
  - **Email:** optional, valid, ≤ 254 characters.
  - **Phone:** optional, must normalize.
  - **Email or phone:** at least one is required. Otherwise `errors.contact = "Please enter an email address or a phone number."`
  - **Message:** ≤ 2000 characters; required for `question` and `contact`.
  - **Showing:**
    - `preferredDate` is required, between today and today + 90 days (Chicago).
    - `preferredTime` is one of `morning|afternoon|evening|specific`.
    - With `specific`, `specificTime` `HH:MM` between 08:00 and 20:00 is required and stored as the time.
  - **Marketing:** `marketingConsent` is true only for `"on"`.
  - **Consultation:** numeric preferences are parsed leniently; invalid ones are dropped, never errors.
  - Error messages are plain and specific: `Please enter your name.`, `Please enter a valid email address.`, `Please enter a valid US phone number.`, `Please choose a date from today up to 90 days ahead.`, `Please choose a time between 8:00 AM and 8:00 PM.`
- [ ] **Step 1: Write failing tests:**
  - The three phone formats → `+16155550100`; `555-0100` → null; `1 (615) 555-0100` → `+16155550100`.
  - Email ` Jo@Example.COM ` normalizes to `jo@example.com`.
  - Neither email nor phone → `errors.contact`.
  - **Dates:**
    - with `now = 2026-11-22T05:30:00Z` (still Nov 21 in Chicago), `2026-11-21` is valid and `2026-11-20` is invalid;
    - today + 91 days is invalid.
  - `specific` without a time → `errors.specificTime`; `07:30` → error; `14:00` → ok.
  - A question without a message → `errors.message`.
  - Consultation `minPrice=abc` is dropped without error.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with Zod plus small helpers (dates via `Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" })`).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(leads): inquiry validation`.

### Task 6: Spam protection, rate limiting, and IP hashing

**Files:**
- Create: `src/server/security/{form-token,rate-limit,ip}.ts`
- Modify: `src/server/config/env.ts` (+ `TOKEN_SIGNING_SECRET`), `src/server/config/access.ts` (startup check), `.env.example`
- Test: `tests/unit/server/security/*.test.ts`, `tests/unit/server/config/env.test.ts` (extend)

**Interfaces:**
- Produces:
  ```ts
  // env: TOKEN_SIGNING_SECRET — string ≥ 32 chars. Required when APP_MODE=production (assertStartupConfig throws);
  // in development falls back to a fixed dev-only value with a one-time console warning.
  function getSigningSecret(env: AppEnv): string;
  function issueFormToken(secret: string, now: Date): string;   // base64url(JSON{iat,nonce}).base64url(HMAC-SHA256)
  type TokenCheck = { ok: true; nonce: string } | { ok: false; reason: "invalid" | "too_fast" | "expired" };
  function verifyFormToken(token: string, secret: string, now: Date): TokenCheck;  // too_fast < 3 s; expired > 24 h
  type RateLimiter = { hit(key: string, now: number): { allowed: boolean; retryAfterMs: number } };
  function createMemoryRateLimiter(opts: { limit: number; windowMs: number }): RateLimiter;  // sliding window
  function clientIp(headers: Headers): string | null;           // first X-Forwarded-For entry, else X-Real-IP
  function hashIp(ip: string | null, secret: string): string | null;  // HMAC-SHA256 hex, first 32 chars
  ```
- [ ] **Step 1: Write failing tests:**
  - **Tokens:**
    - a token verifies after 3 seconds;
    - at 2 seconds it is `too_fast`;
    - after 25 hours it is `expired`;
    - a flipped character is `invalid`;
    - a token signed with another secret is `invalid`;
    - two tokens have different nonces.
  - **Limiter (limit 5 / 10 min):** the 6th hit is blocked with `retryAfterMs > 0`; after the window, allowed again; keys are independent.
  - **clientIp:** `"203.0.113.9, 10.0.0.1"` → `203.0.113.9`; no headers → null.
  - **hashIp:** same input gives the same output; null gives null; the raw IP is not a substring of the hash.
  - **Startup:** `assertStartupConfig` throws in production without `TOKEN_SIGNING_SECRET`; a secret shorter than 32 characters is an env error.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement with Node `crypto` (`createHmac`, `randomBytes`, `timingSafeEqual`).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(security): form tokens, rate limiting, ip hashing`.

### Task 7: Email, CRM sync, and the outbox processor

**Files:**
- Create: `src/server/email/{email-provider,file-email,templates}.ts`, `src/server/crm/{crm-provider,local-crm}.ts`, `src/server/leads/outbox.ts`, `scripts/process-outbox.ts`, `src/app/dev/mail/page.tsx`, `src/app/dev/mail/[id]/page.tsx`
- Modify: `src/server/config/env.ts` (+ `EMAIL_PROVIDER`, `EMAIL_FROM`, `AGENT_NOTIFICATION_EMAIL`), `.env.example`, `.gitignore` (`/.dev-mail/`), `package.json` (`outbox:run`)
- Test: `tests/unit/server/email/templates.test.ts`, `tests/unit/server/email/file-email.test.ts`, `tests/integration/outbox.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type EmailMessage = { to: string; subject: string; text: string; html: string; tag: string };
  interface EmailProvider { readonly key: string; send(msg: EmailMessage): Promise<void> }
  class FileEmailProvider implements EmailProvider { constructor(dir: string) }   // writes {id}.json (meta+text+html) to .dev-mail/
  function getEmailProvider(env: AppEnv): EmailProvider | null;                  // "file" → FileEmailProvider(".dev-mail"); "none" → null
  // env: EMAIL_PROVIDER "file" | "none" (default "file" in development, "none" in production until D3);
  //      EMAIL_FROM (default "Punya Homes <no-reply@punyahomes.invalid>"); AGENT_NOTIFICATION_EMAIL (optional email)
  function agentNotificationEmail(d: InquiryEmailData, settings: SiteSettings): Omit<EmailMessage, "to">;
  function visitorConfirmationEmail(d: InquiryEmailData, settings: SiteSettings): Omit<EmailMessage, "to">;
  type InquiryEmailData = { kind: InquiryType; leadName: string; email: string | null; phone: string | null; message: string | null;
    listing: ListingSnapshot | null; listingFound: boolean | null; showing: { preferredDate: string; preferredTime: string } | null;
    preferences: unknown; marketingConsent: boolean; receivedAt: Date };
  interface CrmProvider { readonly key: string; syncInquiry(inquiryId: string): Promise<void> }
  class LocalCrmProvider implements CrmProvider {}   // leads already live in our DB → no-op
  function processOutbox(deps: { db: PrismaClient; email: EmailProvider | null; crm: CrmProvider; settings: SiteSettings;
    agentEmail: string | null; now?: Date; limit?: number }): Promise<{ done: number; retried: number; failed: number }>;
  ```
- Email templates:
  - **Agent notification:**
    - subject `New {kind label}: {name}` (for example `New showing request: Jordan Lee`);
    - body: every submitted field, the listing snapshot and MLS #, a `listingFound` warning when false, the marketing consent value and the received time in Chicago time.
  - **Visitor confirmation:**
    - subject `We received your request — Punya Homes`;
    - body: the exact success copy for the kind, and what they asked about;
    - **no marketing content**.
  - **Both:** end with the brokerage identification block (agent name, REALTOR®, brokerage name, brokerage phone when set). All values are HTML-escaped.
- Processor rules:
  - It picks `PENDING` events with `nextAttemptAt ≤ now` (oldest first, `limit` default 20). Each event is claimed with a conditional update (`attempts` increment where status still `PENDING`) so concurrent runs don't double-send.
  - **Success** → `DONE`.
  - **Error** → `attempts < 5` ? stay `PENDING` with `nextAttemptAt = now + 2^attempts minutes` and `lastError` holding the message only : `FAILED`.
  - **No provider or recipient:**
    - `email.agent_notification` without `agentEmail`, or with no email provider → `DONE` with `lastError = "skipped: no recipient/provider"`;
    - `email.visitor_confirmation` → same rule.
  - It never logs personal data (ids and types only).
- **`/dev/mail`:** development only (`notFound()` otherwise). It lists messages newest first (time, to, subject); `/dev/mail/[id]` shows the HTML in a sandboxed `<iframe srcDoc>` and the text version.
- **`pnpm outbox:run`:** runs `processOutbox` once from the CLI (tsx).
- [ ] **Step 1: Write failing tests:**
  - **Templates:**
    - agent subject for a showing is `New showing request: Jordan Lee`;
    - a name `<script>` appears escaped in the HTML;
    - the visitor email contains the exact showing success sentence and `Realty ONE Group Music City`;
    - the visitor email does not contain the word `newsletter` or any marketing copy.
  - **FileEmailProvider** (temp dir): `send` writes 1 JSON file whose `subject` matches.
  - **Outbox** (integration):
    - after `recordInquiry`, `processOutbox` with a fake email provider sends 2 emails and marks 3 events `DONE`;
    - a provider that throws once leaves the event `PENDING` with attempts 1, and it is `DONE` on a run after `nextAttemptAt`;
    - 5 failures → `FAILED`;
    - with `agentEmail: null` the agent event is `DONE` with the `skipped` note and nothing is sent;
    - two concurrent `processOutbox` calls send each email once.
- [ ] **Step 2:** Run `pnpm test` and `pnpm test:db`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run both suites. Expected: PASS.
- [ ] **Step 5: Commit** `feat(leads): email notifications via outbox; dev mail viewer`.

### Task 8: The submit action and the inquiry form

**Files:**
- Create: `src/app/inquiry/actions.ts`, `src/components/inquiry/{InquiryForm,ConsentNotice}.tsx`
- Test: `tests/unit/app/inquiry-action.test.ts`, `tests/unit/components/inquiry/inquiry-form.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  type InquiryFormState =
    | { status: "idle"; token: string }
    | { status: "error"; token: string; errors: FieldErrors; values: Record<string, string> }
    | { status: "success"; token: string; kind: InquiryKind };
  // "use server"
  function submitInquiry(prev: InquiryFormState, formData: FormData): Promise<InquiryFormState>;
  ```
- `submitInquiry` order:
  1. Read the fields.
  2. If the honeypot field `website` is non-empty → return fake success, store nothing.
  3. `verifyFormToken`: `too_fast` → fake success (store nothing); `invalid` or `expired` → `errors.form = "This form has expired. Please submit it again."`.
  4. Rate limit by `ip:{hash}` (5 / 10 min) and `email:{normalized}` (10 / 24 h): blocked → `errors.form = "Too many requests. Please wait a few minutes and try again."`.
  5. `validateInquiry`; on errors, return them with the typed values.
  6. **Listing:** if `listingId` is present, look it up via `getListingService().getById` and build the snapshot server-side. Not found → `found: false`, snapshot null.
  7. `recordInquiry`.
  8. `after(() => processOutbox(...))`.
  9. Return success with a **new** token.
  - Any error in steps 6–8 (for example the database is down) → `errors.form = "We couldn't send your message. Please try again in a moment."` plus the typed values. It never throws to the error boundary.
- `<InquiryForm kind listing? initialToken settings/>` (client, `useActionState`):
  - **Always:** fields Name, Email, Phone, the hidden honeypot `website` (visually hidden, `tabIndex=-1`, `autoComplete="off"`, `aria-hidden`), a hidden `token` and a hidden `kind`.
  - **Message:** for `contact` (label `Message`), `question` (label `Your question`) and `property_info` (label `Message (optional)`).
  - **Showing:**
    - read-only `Property address` and `Property identifier` (MLS #) shown from the listing, plus a hidden `listingId`;
    - `Preferred showing date` (`type=date`, `min` today in Chicago);
    - `Preferred time` (Morning / Afternoon / Evening / A specific time; the time input appears for specific);
    - `Additional message`.
  - **Consultation:** optional `Preferred location`, `Price range` (min/max selects), `Bedrooms`, `Bathrooms`, then `Message`.
  - **Every form:**
    - `<ConsentNotice/>` text: `By sending this form, you agree that Punya Nepal of Realty ONE Group Music City may contact you about your request by email or phone. We do not sell your information. See our Privacy Policy.` (linked; marked `requires broker/legal review` in a code comment);
    - the unchecked checkbox `Also email me occasional Middle Tennessee market updates (optional)`.
  - **Submit labels:** `Request a Showing`, `Send Question`, `Send Message`, `Request Consultation`. The button is disabled while pending.
  - **Errors:** a summary at the top (`role="alert"`) plus per-field messages via `aria-describedby`. Typed values are kept.
  - **Success:** the form is replaced with the success copy (exact text per kind) in `role="status"`, plus a `Send another message` button that resets with the new token.
  - Works without JavaScript (plain form POST to the server action).
- [ ] **Step 1: Write failing tests:**
  - **Action** (mock `getDb`/`recordInquiry`, `getListingService`, `after`, and `headers`):
    - honeypot → success and `recordInquiry` not called;
    - token 1 s old → success, not called;
    - expired token → `errors.form`;
    - 6th submission from the same IP → rate-limit error with the values kept;
    - valid showing for a known id → `recordInquiry` called with a server snapshot whose `price` comes from the listing even if the form posted `price=1`;
    - unknown `listingId` → still recorded with `found: false`;
    - `recordInquiry` throwing → `errors.form` "couldn't send", values kept, no throw;
    - success returns a different token than the one submitted.
  - **Form:**
    - showing kind renders the address and MLS # read-only and the date `min` equals today (Chicago);
    - choosing "A specific time" reveals the time input;
    - an error state shows the alert summary, the field message linked by `aria-describedby`, and the typed name kept;
    - a success state shows the exact showing sentence.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5: Commit** `feat(leads): inquiry form and submit action`.

### Task 9: Contact panel on details pages, and the /contact page

**Files:**
- Create: `src/components/listing-detail/{ContactPanel,MobileContactBar}.tsx`, `src/components/inquiry/FormTabs.tsx`
- Modify: `src/app/homes/[id]/[slug]/page.tsx`, `src/app/contact/page.tsx` (replace the stub)
- Test: `tests/unit/components/listing-detail/contact-panel.test.tsx`, `tests/unit/app/contact-page.test.tsx`

**Interfaces:**
- **Details page section `#contact-punya`** holds `<FormTabs active listing token settings/>` with tabs `Schedule a Showing | Ask a Question | Send a Message`, which map to kinds `showing | question | property_info`.
  - The active tab comes from the `?inquiry=showing|question|message` search param (default `showing`), so it works without JavaScript.
  - With JavaScript, tabs switch client-side (`role="tablist"`, arrow keys) and update the URL with `router.replace(..., { scroll: false })`.
- **`<ContactPanel settings listing/>`** (desktop sticky sidebar, `lg+`):
  - the exact heading and text from Global Constraints;
  - buttons:
    - `Schedule a Showing` → `?inquiry=showing#contact-punya`
    - `Ask a Question` → `?inquiry=question#contact-punya`
    - `Send a Message` → `?inquiry=message#contact-punya`
    - `Call Punya` → `tel:` only when `agentPhone` is set
  - Wording refers to Punya as the buyer's agent contact. It never says "listing agent".
- **`<MobileContactBar/>`** (below `lg`): a fixed bottom bar with `Schedule a Showing` and `Message`, plus `Call` when a phone is set. The page gets bottom padding so the footer isn't covered.
- **`/contact`:**
  - H1 `Contact Punya`;
  - `<FormTabs>` with tabs `Send a Message | Request a Buyer Consultation` (kinds `contact | consultation`); `?type=consultation` preselects the second, which keeps the homepage button working;
  - phone and email links from settings (hidden when unset; `ToConfirm` in development);
  - a short "Serving Middle Tennessee" list of the 17 markets linking to the city pages.
  - Metadata title `Contact Punya | Punya Homes`.
- [ ] **Step 1: Write failing tests:**
  - **ContactPanel:**
    - exact heading and text;
    - the 3 links' hrefs;
    - no `Call Punya` when `agentPhone` is null; present with `tel:6155550100` when set;
    - the panel text never contains `listing agent`.
  - **FormTabs:** `active="question"` renders the question form; clicking `Schedule a Showing` shows the showing fields.
  - **Contact page module:** `?type=consultation` renders the consultation form; the default renders the contact form.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. On the details page, the server renders a fresh `issueFormToken` for the form.
- [ ] **Step 4:** Run (PASS). Manual check in `pnpm dev` at 1280px and 390px.
- [ ] **Step 5: Commit** `feat(details): contact panel, mobile contact bar, and contact page`.

### Task 10: End-to-end tests and documentation

**Files:**
- Create: `tests/e2e/details-inquiry.spec.ts`
- Modify: `docs/SETUP.md` (email viewer, outbox, new env vars), `CLAUDE.md` (commands), `.env.example`

- [ ] **Step 1: Write e2e tests** (all projects unless noted):
  - **Homepage → details:**
    - homepage card `View Details` → URL `/homes/demo-…/…`;
    - h1 is the street address;
    - the DEMO badge, `MLS #DEMO-` and the attribution text are visible.
  - **Old or wrong slug:** `/homes/demo-0001/wrong` redirects to the canonical slug; `/homes/nope/x` shows `This home is no longer available.`
  - **Gallery (desktop):** `View all … photos` opens the viewer, ArrowRight advances the counter, and Escape closes it.
  - **Showing request:**
    - fill name, email, a date 3 days ahead (Chicago) and Afternoon;
    - wait 3 seconds before submit (min fill time);
    - the exact success sentence appears;
    - `/dev/mail` lists a new `New showing request:` message within 5 seconds (poll; `AGENT_NOTIFICATION_EMAIL` set in the Playwright `webServer` env).
  - **Validation:** submit with no email and no phone → the alert shows `Please enter an email address or a phone number.` and the typed name is kept.
  - **Double submit (desktop):** double-click submit → one success; `/dev/mail` count increases by exactly one `New showing request` (checked via a fresh unique name).
  - **Phone:** the mobile contact bar `Schedule a Showing` scrolls to and shows the showing form.
  - **Contact page:** `/contact?type=consultation` shows `Request Consultation`; submitting a valid consultation shows the generic success copy.
  - **Similar homes:** the details page shows a `Similar homes` heading with at least 1 card, none linking to the current page.
- [ ] **Step 2:** Run `pnpm test:e2e`. Expected: all pass. Fix failures in the owning task's code.
- [ ] **Step 3:** Update the docs: the dev email viewer at `/dev/mail`, `pnpm outbox:run`, `AGENT_NOTIFICATION_EMAIL`, `TOKEN_SIGNING_SECRET`, `EMAIL_PROVIDER`, and that production email waits on decision D3.
- [ ] **Step 4: Full verification** (stop the dev server first): `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm build && pnpm test:e2e`. Expected: all succeed.
- [ ] **Step 5: Commit** `test(e2e): details and inquiry flows; docs: email and leads`.

---

## Phase 3 exit (report to owner)

Run the app, check for errors, run all tests, and report what was completed and what remains. Phase 4 covers saved homes (device), saved searches, email-confirmed alerts and manage links. Wait for the owner's approval before writing the Phase 4 plan.
