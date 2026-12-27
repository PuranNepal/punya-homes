# Phase 6: Admin Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Punya a private admin area to sign in with an emailed link, work leads and showing requests, edit website settings, complete deletion requests, and run dev tools.

**Architecture:**
- **Sign-in is built in-house, not with Auth.js** (owner decision, 2026-12-27). Auth.js 5 is still beta and its Prisma adapter does not support Prisma 7.
  - A random sign-in token is emailed. Only its SHA-256 hash is stored. It is single-use and lasts 15 minutes.
  - Clicking "Sign in" on the link page creates a database session. Its random token sits in an httpOnly cookie, and only the hash is stored.
  - Every admin page and every admin action calls `requireAdmin()` on the server. That re-checks the session and that the email is still in `ADMIN_EMAILS`.
- **Admin logic lives in `src/server/admin/*`.** Each function takes `db` (and `actor` for changes), so integration tests can drive it directly. Pages and actions stay thin.
- **Website settings become database overrides.** One `SiteSetting` row is merged over `SITE_DEFAULTS` and cached for 30 seconds, and every save is audit-logged. A database error returns the defaults. Defaults have no brokerage phone, so the site stays private: the access check fails closed.

**Tech Stack:** Next.js 16 App Router (server components, server actions, `cookies()`), React 19, TypeScript strict, Tailwind v4, Zod 4, Prisma 7, Vitest + Testing Library, Playwright.

**Spec:**
- `docs/superpowers/specs/2026-11-21-punya-homes-website-design.md`:
  - §5.9 Admin dashboard;
  - §5.2 `ADMIN_EMAILS` and the per-request public check;
  - §5.8 step 4 (`DataDeletionRequest`) and step 6 (the alert job is triggered from the admin);
  - §5.13 tests: admin sign-in and sign-out, non-admin blocked, form → lead stored → admin sees it.
- `docs/superpowers/specs/owner-website-spec-2026-11-21.md` §10 Administrative dashboard.
- **Deliberate change to the spec, decided by the owner:** sign-in uses our own emailed link instead of Auth.js. Task 10 updates the spec and CLAUDE.md to say so.

## Global Constraints

- CLAUDE.md non-negotiables apply:
  - no secrets in client code, logs, commits or error messages (never log a sign-in or session token);
  - no real buyer data in tests (use `@example.test` addresses);
  - never claim compliance.
- **Lead statuses** (owner spec, labels verbatim): New, Contacted, Qualified, Showing Requested, Actively Searching, Under Contract, Closed, Inactive.
- **Showing statuses** (labels verbatim): Requested, Contacted, Scheduled, Completed, Cancelled, Declined.
- **IDX configuration is a read-only status panel.** It shows the provider, the kind, whether authorization is confirmed, and which credentials are present (yes/no), never their values. No IDX credential names are defined yet (decision D5), so it says so instead of inventing names.
- **Editing a compliance field shows the note `Broker approval required`.** The compliance fields are: agent licensed name, brokerage name, brokerage phone, IDX disclaimer, fair housing statement.
- **Consent and privacy-notice wording is not editable here.** Spec §5.9 lists "privacy notice text and version", but those texts are versioned constants in code (`CONTACT_NOTICE_VERSION`, `SEARCH_ALERTS_CONSENT_VERSION`, `MARKETING_CONSENT_VERSION`), and each stored `ConsentRecord` points at a version. Editing the wording without a code change would break that link. They stay in code until broker review settles the wording (checklist D1, D4).
- **Dev tools exist only on the local dev server** (`isDevServer(env)`). Anywhere else, the page returns 404 and its actions do nothing.
- **Sign-in copy** (verbatim):
  - after a request: `If that email is allowed to sign in, we've sent a sign-in link. It expires in 15 minutes.`
  - bad or used link: `That sign-in link has expired or was already used. Request a new one.`
  - after sign-out: `You're signed out.`
- **Admin email:**
  - subject `Your Punya Homes admin sign-in link`;
  - the body includes the link and `If you didn't ask to sign in, you can ignore this email.`
- **Limits:**
  - sign-in token TTL 15 minutes, session TTL 12 hours (absolute);
  - sign-in requests limited to 5 per 15 minutes per IP hash and 3 per 15 minutes per email;
  - note body 1–2000 characters, task title 1–200 characters;
  - leads 25 per page, showings 25 per page.
- **Cookie:** `punya_admin`, httpOnly, `sameSite: "lax"`, `path: "/admin"`, `secure` only when `NODE_ENV === "production"`. Secure cookies on `http://localhost` break WebKit in the phone e2e project.
- **Admin pages are excluded from search engines** (`robots: { index: false, follow: false }` metadata), in addition to the private gate.

## Review Focus

1. **Someone who is not an admin, or no longer one, gets no data.** This covers:
   - a missing, forged or expired session cookie;
   - a session whose email was removed from `ADMIN_EMAILS` after sign-in;
   - a server action posted directly.

   Each gets the sign-in page and never lead data. Tests: Task 2 (`findAdminSession` returns null for a removed email or an expired session) and Task 3 (the guard scan: every admin page and action calls `requireAdmin()` first).
2. **Sign-in link misuse:**
   - using a link twice;
   - an expired link;
   - a mail scanner prefetching the link;
   - asking with a non-admin email.

   Expected: one use only; GET never signs in (a button POSTs); the non-admin gets the identical message and no email is written. Tests: Task 2 and the Task 10 e2e.
3. **Bad settings input never saves:**
   - a blank required field;
   - a portrait URL like `//evil.example/x.jpg` or `https://…`;
   - featured areas not in the service areas;
   - a 10,000-character text.

   Each is rejected per field, nothing is written, and no audit entry is made. A database outage while reading settings serves the defaults, which keeps the site private. Tests: Task 4.
4. **Completing a deletion request leaves no personal data.** Name, email, phone, messages, preferences, notes, IP hashes, saved searches and the subscriber are all gone. Clicking "Complete" twice is harmless. A lead linked only by email (no `leadId` on the request) is anonymized too. Test: Task 9.
5. **Junk query parameters on admin lists:** `status=FOO`, `page=-1`, `page=999`, `from=2026-13-40` and a 500-character `q` each drop just that filter (or clamp the page) and never cause an error page. Tests: Tasks 6 and 8.

---

### Task 1: Database models, admin config, and labels

**Files:**
- Modify: `prisma/schema.prisma`; create migration `prisma/migrations/<timestamp>_admin_dashboard/` via `pnpm exec prisma migrate dev --name admin_dashboard`
- Modify: `src/server/config/env.ts`, `.env.example`
- Create: `src/domain/admin-labels.ts`
- Test: `tests/unit/server/config/env.test.ts` (extend), `tests/unit/domain/admin-labels.test.ts`

**Interfaces:**
- Produces, in Prisma:
  - `AdminSignInToken { id, tokenHash @unique, email, expiresAt, usedAt?, createdAt }`.
  - `AdminSession { id, tokenHash @unique, email, expiresAt, createdAt, @@index([email]) }`.
  - `FollowUpTask { id, leadId → Lead, title, dueDate String? /// YYYY-MM-DD, completedAt?, createdBy, createdAt, @@index([leadId]) }`.
  - `SiteSetting { key @id, value Json, updatedAt @updatedAt, updatedBy }`.
  - `AuditLog { id, actor, action, targetType, targetId?, detail Json?, createdAt, @@index([createdAt]) }`.
  - `Activity` gains `actor String?` and `showingRequestId String?` with an optional relation to `ShowingRequest`. `ShowingRequest` gains `activities Activity[]`, and `Lead` gains `tasks FollowUpTask[]`.
- Produces in `AppEnv`: `ADMIN_EMAILS: string[]`, a comma-separated env value that is trimmed, lowercased, deduplicated, and each entry validated with `z.email()`. It defaults to `[]`.
- Produces in `admin-labels.ts`:
  - `LEAD_STATUS_LABEL: Record<LeadStatus, string>`;
  - `SHOWING_STATUS_LABEL: Record<ShowingStatus, string>`;
  - `INQUIRY_TYPE_LABEL: Record<InquiryType, string>` (Contact, Property info, Question, Showing request, Consultation, Saved homes, Alert request).

- [ ] **Step 1: Write failing tests**

```ts
// env.test.ts additions
test("ADMIN_EMAILS parses, trims, lowercases and dedupes", () => {
  expect(parseEnv({ ADMIN_EMAILS: " Admin@Example.test, admin@example.test ,b@example.test" }).ADMIN_EMAILS)
    .toEqual(["admin@example.test", "b@example.test"]);
  expect(parseEnv({}).ADMIN_EMAILS).toEqual([]);
  expect(parseEnv({ ADMIN_EMAILS: "" }).ADMIN_EMAILS).toEqual([]);
});
test("ADMIN_EMAILS rejects a non-email entry", () => {
  expect(() => parseEnv({ ADMIN_EMAILS: "admin@example.test,nope" })).toThrow(/ADMIN_EMAILS/);
});
// admin-labels.test.ts
test("labels match the owner's status names exactly", () => {
  expect(Object.values(LEAD_STATUS_LABEL)).toEqual(["New", "Contacted", "Qualified", "Showing Requested", "Actively Searching", "Under Contract", "Closed", "Inactive"]);
  expect(Object.values(SHOWING_STATUS_LABEL)).toEqual(["Requested", "Contacted", "Scheduled", "Completed", "Cancelled", "Declined"]);
});
```

- [ ] **Step 2: Run them.** Run: `pnpm exec vitest run tests/unit/server/config/env.test.ts tests/unit/domain/admin-labels.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the env field and the labels.** Add `ADMIN_EMAILS` to `.env.example`, with a comment saying only these emails can sign in to `/admin` and that empty means nobody can.
- [ ] **Step 4: Edit the schema and run the migration.** Run: `pnpm exec prisma migrate dev --name admin_dashboard`. Expected: the migration is created and applied, and the client is regenerated.
- [ ] **Step 5: Verify.** Run: `pnpm exec vitest run tests/unit/server/config tests/unit/domain && pnpm typecheck && pnpm test:db`. Expected: all PASS. The existing integration tests still pass, since the new columns are optional.
- [ ] **Step 6: Commit** `feat(admin): data models and ADMIN_EMAILS`.

### Task 2: Sign-in core

**Files:**
- Create: `src/server/admin/auth.ts`. Pure (no `server-only`), so integration tests can import it. It takes `db` and `env`.
- Modify: `src/server/email/templates.ts` (add `adminSignInEmail`)
- Test: `tests/integration/admin-auth.test.ts`, `tests/unit/server/email/admin-sign-in-email.test.ts`

**Interfaces:**
- Produces:
  - Constants: `ADMIN_SESSION_COOKIE = "punya_admin"`, `SIGN_IN_TOKEN_TTL_MS = 15 * 60_000`, `ADMIN_SESSION_TTL_MS = 12 * 3_600_000`.
  - `hashToken(token: string): string`, SHA-256 hex.
  - `isAdminEmail(env: Pick<AppEnv, "ADMIN_EMAILS">, email: string): boolean`. It compares a trimmed, lowercased email.
  - `requestSignIn(deps: { db; env; email: EmailProvider | null; settings: SiteSettings; now: Date }, rawEmail: string): Promise<{ sent: boolean }>`:
    - For an admin email it creates the token: 32 random bytes, base64url, stored hashed.
    - It sends `adminSignInEmail({ url: siteUrl(env, "/admin/sign-in/verify?token=" + token) })`.
    - It returns `{ sent: false }` for a non-admin email, and for no provider (logging only `Admin sign-in link not sent: no email provider configured`).
  - `consumeSignInToken(db, env, token: string, now: Date): Promise<{ sessionToken: string; expiresAt: Date } | null>`:
    - The "mark used" step is atomic: `updateMany where { tokenHash, usedAt: null, expiresAt > now }`, and it must return count 1.
    - It re-checks `isAdminEmail`, then creates an `AdminSession`.
  - `findAdminSession(db, env, sessionToken: string | undefined, now: Date): Promise<{ email: string } | null>`. It returns null when the token is missing or unknown, the session has expired, or the email is no longer an admin.
  - `endAdminSession(db, sessionToken: string | undefined): Promise<void>`, which deletes by hash.
  - `adminSignInEmail(d: { url: string }, settings: SiteSettings): Built`, using the subject and line from Global Constraints.

- [ ] **Step 1: Write failing integration tests** in `admin-auth.test.ts`:
  - **Setup:** `beforeEach` clears `adminSession` and `adminSignInToken`. The env comes from `parseEnv({ ADMIN_EMAILS: "admin@example.test" })`. Use a capturing fake `EmailProvider`.
  - `requestSignIn` for `Admin@Example.test` sends one email to `admin@example.test`. Its text contains `/admin/sign-in/verify?token=`, the stored `tokenHash` differs from the token in the link, and `{ sent: true }` is returned.
  - `requestSignIn` for `other@example.test` sends nothing, stores nothing, and returns `{ sent: false }`.
  - With a null provider it stores nothing and returns `{ sent: false }`.
  - `consumeSignInToken`:
    - with the emailed token, it returns a session token, and `findAdminSession` with it returns `{ email: "admin@example.test" }`;
    - a second consume of the same token returns null;
    - a consume at `now + 15 min + 1 ms` returns null;
    - a garbage token returns null.
  - `findAdminSession`:
    - at `now + 12 h + 1 ms` it returns null;
    - with an env whose `ADMIN_EMAILS` is `[]` it returns null for a valid session (email removed);
    - with `undefined` it returns null.
  - `endAdminSession` → `findAdminSession` returns null.
- [ ] **Step 2: Write the failing email unit test.** It checks the subject equals `Your Punya Homes admin sign-in link`, and that the text contains the URL and `If you didn't ask to sign in, you can ignore this email.`. Run both: `pnpm exec vitest run tests/unit/server/email/admin-sign-in-email.test.ts && pnpm test:db tests/integration/admin-auth.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `auth.ts` and the template.** Use `node:crypto` `randomBytes` and `createHash`.
- [ ] **Step 4: Run the same commands.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): sign-in links and sessions`.

### Task 3: Sign-in pages, admin shell, overview, sign-out

**Files:**
- Create: `src/server/admin/session.ts`. It is `server-only` and uses `next/headers` `cookies()`. It exports `getAdmin(): Promise<{ email: string } | null>` and `requireAdmin(): Promise<{ email: string }>`, which calls `redirect("/admin/sign-in")` when there is no admin.
- Create: `src/app/admin/layout.tsx`, which only sets the noindex metadata.
- Create: `src/app/admin/sign-in/page.tsx`, `src/app/admin/sign-in/SignInForm.tsx`, `src/app/admin/sign-in/verify/page.tsx`, `src/app/admin/sign-in/actions.ts`.
- Create: `src/app/admin/(protected)/layout.tsx` (renders `AdminNav`), `src/app/admin/(protected)/page.tsx` (the overview), `src/app/admin/(protected)/actions.ts` (`signOutAction`), `src/components/admin/AdminNav.tsx`.
- Test: `tests/unit/components/admin/sign-in.test.tsx`, `tests/unit/admin/guard-scan.test.ts`

**Interfaces:**
- Consumes: Task 2's `auth.ts`.
- Produces:
  - `requireAdmin()`. Every later page and action calls it as its first statement.
  - `AdminNav` links: Overview `/admin`, Leads `/admin/leads`, Showings `/admin/showings`, Settings `/admin/settings`, Data requests `/admin/data-requests`, and Dev tools `/admin/dev` (dev server only). It also shows the signed-in email and a "Sign out" button.
- **Actions in `sign-in/actions.ts`:**
  - `requestSignInAction(prev, formData)`:
    - It applies the rate limits from Global Constraints, using `clientIp` and `hashIp` from `src/server/security/ip.ts`.
    - It always returns `{ status: "sent" }` with the neutral copy, and also when rate limited.
    - It sends via `getEmailProvider(getEnv())` and `getSiteSettings()`.
  - `completeSignInAction(formData)`:
    - It reads `token` and consumes it.
    - On success it sets the cookie (attributes from Global Constraints, expiry = session expiry) and redirects to `/admin`.
    - On failure it redirects to `/admin/sign-in?error=expired`.
- **Sign-in page:**
  - It shows the neutral message after a submit, the expired message for `?error=expired`, and `You're signed out.` for `?signed-out=1`.
  - On the dev server, when `ADMIN_EMAILS` is empty, it also shows `No admin emails are configured. Set ADMIN_EMAILS in .env.local.`
  - A signed-in admin visiting it is redirected to `/admin`.
- **Verify page:** a GET never consumes the token. It renders a form with a hidden `token` and the button `Sign in to Punya Homes admin`, posting to `completeSignInAction`.
- **Overview:** each count is a link. The counts are:
  - "New leads" (status NEW);
  - "Showing requests to contact" (REQUESTED);
  - "Open data requests" (not completed);
  - "Follow-ups due" (not completed, `dueDate <= todayInChicago(now)`).

- [ ] **Step 1: Write failing tests.**
  - `sign-in.test.tsx` renders `SignInForm` with a stub action. It checks an email field labelled `Email` and a button `Send sign-in link`, and that after the action resolves `{ status: "sent" }` the neutral copy shows.
  - `guard-scan.test.ts` reads every `page.tsx` and `actions.ts` under `src/app/admin/(protected)` from disk. For each exported async function it asserts the body contains `await requireAdmin()` before any other `await`. For dev-tool actions, `requireAdmin` may come right after the `isDevServer` check.

  ```ts
  const files = globSync("src/app/admin/(protected)/**/{page,actions}.tsx?", { posix: true });
  expect(files.length).toBeGreaterThan(0);
  for (const f of files) for (const fn of exportedAsyncFunctions(readFileSync(f, "utf8")))
    expect(firstAwait(fn), `${f}: ${fn.name}`).toMatch(/requireAdmin\(\)/);
  ```

  Implement `exportedAsyncFunctions` and `firstAwait` in the test with a small regex over `export (default )?async function`. Dev-tool pages and actions are allowed `if (!isDevServer(getEnv())) notFound()` (or `return`) before it.
- [ ] **Step 2: Run them.** Run: `pnpm exec vitest run tests/unit/components/admin tests/unit/admin`. Expected: FAIL.
- [ ] **Step 3: Implement** the session helpers, the pages, the actions and the nav.
- [ ] **Step 4: Run the tests, plus `pnpm typecheck && pnpm lint`.** Expected: PASS.
- [ ] **Step 5: Check by hand on the dev server.** Start it with `ADMIN_EMAILS=admin@example.test`, request a link, open it from `/dev/mail`, press the button, land on `/admin`, then sign out. Expected: as described above.
- [ ] **Step 6: Commit** `feat(admin): sign-in pages, admin shell, overview`.

### Task 4: Website settings stored in the database

**Files:**
- Create: `src/server/settings/settings-schema.ts` (pure): `editableSettingsSchema`, `EditableSettings`, `COMPLIANCE_FIELDS`, `applyOverrides`, `toEditable`.
- Create: `src/server/settings/settings-store.ts` (pure, takes `db`): `loadSiteSettings`, `createSettingsCache`, `getSiteSettings`, `saveSiteSettings`.
- Modify: `src/server/settings/site-settings.ts`. Remove `getSiteSettings` from it; it keeps `missingPublicSettings` and the types.
- Modify every importer of `getSiteSettings` to import from `settings-store`. Find them with `grep -rn getSiteSettings src`.
- Modify `src/proxy.ts` (async; `resolveAccess(env, await getSiteSettings())`) and `src/instrumentation.ts`, which stays on `SITE_DEFAULTS` with a comment saying the proxy checks the live settings on each request.
- Modify `scripts/run-alerts.ts` and `scripts/process-outbox.ts` to pass `await loadSiteSettings(db)` instead of `SITE_DEFAULTS`.
- Modify unit tests that render a page calling `getSiteSettings`, for example `tests/unit/components/content/content-pages.test.tsx`: add `vi.mock("@/server/settings/settings-store", () => ({ getSiteSettings: async () => SITE_DEFAULTS }))`. Remove the old `getSiteSettings` test from `tests/unit/server/settings/site-settings.test.ts`.
- Test: `tests/unit/server/settings/settings-schema.test.ts`, `tests/unit/server/settings/settings-cache.test.ts`, `tests/integration/settings-store.test.ts`

**Interfaces:**
- `EditableSettings` fields:
  - Required strings, trimmed and non-empty:
    - `agentDisplayName`, `agentLicensedName`, `agentTitle`, `brokerageName`: max 100;
    - `fairHousingStatement`: max 2000;
    - `heroHeadline`: max 120;
    - `heroSubtext`, `consultationText`: max 500.
  - Nullable, where empty becomes null:
    - `brokeragePhone`, `agentPhone`: `^[0-9()+\-.\s]{7,30}$`;
    - `agentEmail`: `z.email()`;
    - `idxDisclaimerText`: max 4000;
    - `whyPunyaIntro`: max 1000;
    - `aboutIntroduction`: max 4000;
    - `portraitUrl`: must match `^/(?!/)[\w\-./]+\.(jpg|jpeg|png|webp)$`;
    - `portraitAlt`: max 200.
  - `serviceAreaSlugs: string[]`: at least 1, each a `MARKETS` slug, deduplicated.
  - `featuredSlugs: string[]`: each must be in `serviceAreaSlugs`, at most 8. The error is on `featuredSlugs`: `Featured areas must also be service areas.`
- `COMPLIANCE_FIELDS = ["agentLicensedName", "brokerageName", "brokeragePhone", "idxDisclaimerText", "fairHousingStatement"] as const`.
- `toEditable(s: SiteSettings): EditableSettings` and `applyOverrides(base: SiteSettings, e: EditableSettings): SiteSettings`:
  - Markets are `MARKETS` filtered to the service areas, in `MARKETS` order.
  - `featured` is true only for `featuredSlugs`, and `featuredOrder` is their position in that array plus 1.
  - `home` and `about` are mapped field by field. `brandName`, `tagline` and `heroImageUrl` are untouched.
- `loadSiteSettings(db): Promise<SiteSettings>`:
  - It reads `SiteSetting` key `"site"`.
  - It returns `applyOverrides(SITE_DEFAULTS, parsed)` when the row parses with `editableSettingsSchema`, otherwise `SITE_DEFAULTS`, logging `Ignoring invalid saved settings`.
- `createSettingsCache(load: () => Promise<SiteSettings>, opts: { ttlMs: number; now?: () => number }): { get(): Promise<SiteSettings>; invalidate(): void }`:
  - When `load` rejects, `get` returns `SITE_DEFAULTS` and logs once, so the site fails closed.
  - Concurrent `get`s share one in-flight load.
- `getSiteSettings()`: the singleton cache over `loadSiteSettings(getDb())`, with a 30 s TTL.
- `saveSiteSettings(db, actor: string, input: unknown, now: Date): Promise<{ ok: true } | { ok: false; errors: Partial<Record<keyof EditableSettings, string>> }>`:
  - It validates the input and upserts the row with `updatedBy: actor`.
  - It writes `AuditLog { action: "settings.updated", targetType: "SiteSetting", targetId: "site", detail: { changed: { [field]: { from, to } } } }` only when something changed.
  - It invalidates the cache.

- [ ] **Step 1: Write failing unit tests:**
  - `toEditable(SITE_DEFAULTS)` parses, and `applyOverrides(SITE_DEFAULTS, toEditable(SITE_DEFAULTS))` deep-equals `SITE_DEFAULTS`.
  - Each Review Focus #3 input fails on its own field: blank `brokerageName`, `portraitUrl` of `//evil.example/x.jpg`, `https://evil.example/x.jpg` and `/x.svg`, featured not in service areas, and a 10,000-character `heroSubtext`.
  - An empty `brokeragePhone` becomes null, and `"(615) 555-0100"` passes.
  - The cache with a rejecting loader returns `SITE_DEFAULTS`. Then `resolveAccess(productionEnv, result).isPublic === false`.
  - The cache serves the cached value until the TTL passes, then reloads, and `invalidate()` forces a reload.
- [ ] **Step 2: Write failing integration tests:**
  - A save of valid changes is followed by `loadSiteSettings` returning them, and there is exactly one `AuditLog` whose `changed` lists only the edited fields.
  - Saving the same values again adds no audit row.
  - An invalid save writes nothing and adds no audit row.
  - A row with corrupt JSON makes `loadSiteSettings` return `SITE_DEFAULTS`.

  `beforeEach` clears `siteSetting` and `auditLog`.
- [ ] **Step 3: Run them.** Run: `pnpm exec vitest run tests/unit/server/settings && pnpm test:db tests/integration/settings-store.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement, then move the imports, the proxy and the scripts.**
- [ ] **Step 5: Run the full checks.** Run: `pnpm test && pnpm test:db && pnpm typecheck && pnpm lint`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(settings): admin-editable settings with audit log`.

### Task 5: Settings page

**Files:**
- Create: `src/app/admin/(protected)/settings/page.tsx`, `src/app/admin/(protected)/settings/actions.ts`
- Create: `src/components/admin/SettingsForm.tsx` (client, `useActionState`), `src/components/admin/IdxStatusPanel.tsx`
- Test: `tests/unit/components/admin/settings-form.test.tsx`, `tests/unit/components/admin/idx-status-panel.test.tsx`

**Interfaces:**
- Consumes: Task 4's `toEditable`, `saveSiteSettings`, `COMPLIANCE_FIELDS`; Task 3's `requireAdmin`.
- `saveSettingsAction(prev, formData)` returns `{ status: "saved" } | { status: "error"; errors }`. Service areas and featured areas are checkbox groups named `serviceAreaSlugs` and `featuredSlugs`.
- `IdxStatusPanel({ env: Pick<AppEnv, "PROPERTY_DATA_PROVIDER" | "IDX_INTEGRATION_KIND" | "IDX_AUTHORIZATION_CONFIRMED">, access: AccessResolution })` shows:
  - Provider: `mock` or `authorized_idx`;
  - Kind, or `Not set`;
  - Authorization confirmed: Yes/No;
  - Credentials: `No IDX credentials are defined yet (decision D5).`;
  - Site access: `Public`, or `Private` with each reason from `resolveAccess`.

  It never renders an env value other than these.
- **Form sections:** Agent and brokerage, Contact, Homepage text, About page, Service areas, Disclaimers. Every compliance field has `Broker approval required` beside it.

- [ ] **Step 1: Write failing tests:**
  - `SettingsForm` with `toEditable(SITE_DEFAULTS)` renders every field with its current value. There are exactly 5 `Broker approval required` notes.
  - A stub action returning `{ status: "error", errors: { brokerageName: "Please enter the brokerage name." } }` puts that text next to the field with `aria-invalid`.
  - `{ status: "saved" }` shows `Settings saved.`
  - `IdxStatusPanel` with an access result whose reasons are `["APP_MODE is not production"]` lists that reason, shows `No IDX credentials are defined yet (decision D5).`, and its text contains no `TOKEN_SIGNING_SECRET` or `SITE_ACCESS_PASSWORD`.
- [ ] **Step 2: Run them.** Run: `pnpm exec vitest run tests/unit/components/admin/settings-form.test.tsx tests/unit/components/admin/idx-status-panel.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** After a save the action calls `revalidatePath("/", "layout")`, so public pages pick up the change.
- [ ] **Step 4: Run them, plus `pnpm typecheck && pnpm lint`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): website settings page`.

### Task 6: Leads list

**Files:**
- Create: `src/server/admin/leads.ts` (pure)
- Create: `src/app/admin/(protected)/leads/page.tsx`, `src/components/admin/LeadFilters.tsx`
- Test: `tests/unit/server/admin/lead-filters.test.ts`, `tests/integration/admin-leads.test.ts`

**Interfaces:**
- `LEAD_PAGE_SIZE = 25`.
- `parseLeadFilters(params: Record<string, string | string[] | undefined>): LeadFilters`. Each field is parsed on its own with `.catch(undefined)`, so one bad value drops only itself:
  - `q`: trimmed, 1–100 chars, otherwise dropped;
  - `status`: `LeadStatus`;
  - `type`: `InquiryType`;
  - `city`: a `MARKETS` slug;
  - `from` and `to`: real `YYYY-MM-DD` dates;
  - `showing`: `"yes" | "no"`;
  - `page`: integer ≥ 1, default 1.
- `listLeads(db, f: LeadFilters): Promise<{ rows: LeadRow[]; total: number; page: number; pageCount: number }>`:
  - `page` is clamped to `pageCount` (at least 1).
  - Sorted by `createdAt` desc.
  - `q` matches name or email (contains, case-insensitive), or `phoneNormalized` containing the digits of `q` when it has at least 3 digits.
  - `type` means the lead has an inquiry of that type.
  - `city` means an inquiry whose `listingSnapshot.city` equals the market name (Prisma JSON path filter).
  - `from`/`to` are America/Chicago calendar days, inclusive.
  - `showing` means the lead has, or does not have, an inquiry with a `showing`.
- `LeadRow = { id; name; email: string | null; phone: string | null; status: LeadStatus; createdAt: Date; inquiryCount: number; latestType: InquiryType | null; hasShowing: boolean; city: string | null }`.
- **Page:** a filter form (GET, so filters live in the URL), a table with the name linked to `/admin/leads/[id]`, status labels from Task 1, and Previous/Next links that keep the filters. Empty state: `No leads match these filters.`

- [ ] **Step 1: Write failing unit tests for `parseLeadFilters`.** Review Focus #5: `status=FOO`, `page=-1`, `from=2026-13-40` and a 500-character `q` each drop only that field, while the other valid fields in the same input survive. An array value takes the first entry.
- [ ] **Step 2: Write failing integration tests.** Seed leads through `recordInquiry`, with fictional `@example.test` data:
  - each filter alone narrows correctly: q by name, q by phone digits, status, type, city, date range, showing yes/no;
  - `page=999` returns the last page;
  - 30 leads give a `pageCount` of 2 and 25 rows on page 1.

  `beforeEach` clears the tables in foreign-key order, including `followUpTask`.
- [ ] **Step 3: Run them.** Run: `pnpm exec vitest run tests/unit/server/admin && pnpm test:db tests/integration/admin-leads.test.ts`. Expected: FAIL.
- [ ] **Step 4: Implement** the module and the page.
- [ ] **Step 5: Run them, plus `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(admin): leads list with search and filters`.

### Task 7: Lead detail, status, notes, and follow-up tasks

**Files:**
- Modify: `src/server/admin/leads.ts` (add `getLeadDetail`)
- Create: `src/server/admin/lead-changes.ts` (pure)
- Create: `src/app/admin/(protected)/leads/[id]/page.tsx`, `src/app/admin/(protected)/leads/[id]/actions.ts`
- Create: `src/components/admin/LeadTimeline.tsx`, `src/components/admin/NoteForm.tsx`, `src/components/admin/TaskList.tsx`
- Test: `tests/integration/admin-lead-changes.test.ts`, `tests/unit/components/admin/lead-timeline.test.tsx`

**Interfaces:**
- `getLeadDetail(db, id): Promise<LeadDetail | null>` returns:
  - the lead's contact fields and status;
  - inquiries, newest first, with type, message, preferences, `savedListings`, `listingId`, `listingSnapshot` and `showing`;
  - consents, with kind, granted, `textVersion`, `createdAt` and `withdrawnAt`;
  - activities, newest first;
  - tasks: open first, by `dueDate`, then completed;
  - saved searches: subscribers where `leadId = id` or `emailNormalized = lead.emailNormalized`, with their searches that are not deleted (name, frequency, confirmed, paused).
- `setLeadStatus(db, actor, leadId, status: LeadStatus, now): Promise<boolean>`:
  - It returns false for an unknown lead or the same status.
  - Otherwise it updates the status and writes `Activity { kind: "status_change", summary: "Status changed from New to Contacted", actor }` plus `AuditLog { action: "lead.status_changed", targetType: "Lead", targetId }`.
- `addLeadNote(db, actor, leadId, body: string, now): Promise<{ ok: true } | { ok: false; error: string }>`:
  - The body is trimmed and must be 1–2000 characters. Errors: `Please write a note.` and `Notes can be up to 2000 characters.`
  - It writes `Activity { kind: "note", summary: body, actor }`.
- `addFollowUpTask(db, actor, leadId, input: { title: string; dueDate?: string }, now)` returns the same shape:
  - title 1–200 characters;
  - `dueDate` is a real `YYYY-MM-DD` or empty.
- `completeFollowUpTask(db, actor, taskId, now): Promise<boolean>` is idempotent: `updateMany where completedAt null`.
- **Page:**
  - contact details with `tel:` and `mailto:` links, and a status select with a Save button;
  - inquiries, where each listing links to `/homes/{listingId}/listing` (the details route accepts any slug) and shows the snapshot address;
  - saved homes sent, saved searches, consent records, notes (form plus list), follow-up tasks (form plus list with "Mark done"), and the timeline (`LeadTimeline`, which shows actor and time);
  - an unknown id calls `notFound()`.

- [ ] **Step 1: Write failing integration tests:**
  - `setLeadStatus` from NEW to CONTACTED writes one activity with that exact summary, plus one audit row. A repeat with the same status returns false and adds nothing.
  - `addLeadNote` rejects a blank note and a 2001-character note, and accepts and stores the actor.
  - `addFollowUpTask` rejects `dueDate: "2026-02-30"`. `completeFollowUpTask` twice sets `completedAt` once.
  - `getLeadDetail` includes a saved search linked only by `emailNormalized`.
  - `getLeadDetail("missing")` is null.
- [ ] **Step 2: Write the failing component test.** `LeadTimeline` renders the activity summaries newest first, each with its actor or `Website`.
- [ ] **Step 3: Run them.** Run: `pnpm test:db tests/integration/admin-lead-changes.test.ts && pnpm exec vitest run tests/unit/components/admin/lead-timeline.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implement.** The actions call `revalidatePath` for the lead page.
- [ ] **Step 5: Run them, plus `pnpm typecheck && pnpm lint`, and the guard scan from Task 3.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(admin): lead detail, status, notes, follow-ups`.

### Task 8: Showing requests

**Files:**
- Create: `src/server/admin/showings.ts` (pure)
- Create: `src/app/admin/(protected)/showings/page.tsx`, `src/app/admin/(protected)/showings/[id]/page.tsx`, `src/app/admin/(protected)/showings/[id]/actions.ts`
- Test: `tests/integration/admin-showings.test.ts`, `tests/unit/server/admin/showing-filters.test.ts`

**Interfaces:**
- `SHOWING_PAGE_SIZE = 25`.
- `parseShowingFilters(params)` returns `{ status?: ShowingStatus; page: number }`, with the same drop-bad-values rule as Task 6.
- `listShowings(db, f)`:
  - Sorted by `preferredDate` asc, then `createdAt` asc, with the page clamped.
  - Each row is `{ id; preferredDate; preferredTime; status; leadId; leadName; listingId: string | null; address: string | null }`.
- `getShowingDetail(db, id)` returns the row fields plus the inquiry message and the notes. Notes are the activities with `showingRequestId = id`, newest first.
- `setShowingStatus(db, actor, id, status, now): Promise<boolean>`. On a change it writes `Activity { kind: "showing_status", showingRequestId, summary: "Showing status changed from Requested to Scheduled", actor }` plus `AuditLog { action: "showing.status_changed" }`.
- `addShowingNote(db, actor, id, body, now)` follows `addLeadNote`'s rules, with `kind: "showing_note"`.
- **List page:** a status filter, and a table showing the date (formatted, for example "Tue, Jan 6, 2027"), the time (morning/afternoon/evening, or HH:MM shown as given), the lead name linked to the lead page, the address linked to the listing, and the status. Empty state: `No showing requests match this filter.`
- **Detail page:** a status select, a note form, the notes list, and the reminder `A showing request is not a confirmed appointment until you confirm it with the buyer.`

- [ ] **Step 1: Write failing tests:**
  - Filters: `status=FOO` is dropped, `page=0` becomes 1.
  - Integration:
    - the list is sorted by preferred date;
    - the status filter works;
    - `setShowingStatus` writes the exact summary and an audit row, and a same-status call is a no-op;
    - `addShowingNote` appears in `getShowingDetail` and also on the lead's timeline, because it is an `Activity` for that lead.
- [ ] **Step 2: Run them.** Run: `pnpm exec vitest run tests/unit/server/admin/showing-filters.test.ts && pnpm test:db tests/integration/admin-showings.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them, plus `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): showing requests`.

### Task 9: Data deletion requests

**Files:**
- Create: `src/server/admin/data-requests.ts` (pure)
- Create: `src/app/admin/(protected)/data-requests/page.tsx`, `src/app/admin/(protected)/data-requests/actions.ts`
- Test: `tests/integration/admin-data-requests.test.ts`

**Interfaces:**
- `listDeletionRequests(db)` returns `{ open: Row[]; completed: Row[] }`:
  - Open requests are sorted by `requestedAt` asc; completed requests are the latest 50 by `completedAt` desc.
  - `Row = { id; requestedAt; completedAt: Date | null; source; contact: string | null }`.
  - `contact` is the subscriber's or lead's email passed through `maskEmail`, or null once deleted.
- `completeDeletionRequest(db, actor, requestId, now): Promise<"completed" | "already" | "not_found">` runs in one transaction:
  1. It claims the request with `updateMany where { id, completedAt: null }` and must get count 1, otherwise it returns `"already"` (or `"not_found"` when the request doesn't exist).
  2. **Leads to anonymize:** `request.leadId`, plus the subscriber's `leadId`, plus any lead whose `emailNormalized` equals the subscriber's `emailNormalized`.
  3. **For each lead:**
     - name becomes `Deleted lead`; email, `emailNormalized`, phone and `phoneNormalized` become null; status becomes INACTIVE;
     - each inquiry's message and preferences become null, and each `savedListings` becomes null;
     - each consent's `ipHash` becomes null. Kind, granted, `textVersion` and the dates are kept as the consent history;
     - all its activities and follow-up tasks are deleted, then one `Activity { kind: "deleted", summary: "Personal information deleted on request", actor }` is created.
  4. **Subscriber:** all its saved searches (rows) are deleted, then the subscriber row is deleted.
  5. It writes `AuditLog { action: "data_request.completed", targetType: "DataDeletionRequest", targetId: requestId }`, with no personal data in `detail`.
- **Page:** "Open" and "Completed" tables. Each open row has a `Complete` button inside a form, with the line `This permanently removes this person's contact details, messages, notes and saved searches. It can't be undone.` Empty open state: `No open requests.`

- [ ] **Step 1: Write failing integration tests.** Build a full fictional record: a lead with two inquiries (one with a showing and saved homes), a consent with `ipHash`, a note, a task, and a subscriber with two saved searches. Then create the request through `requestDeletion` from `src/server/alerts/manage.ts`, using a signed manage token.
  - After `completeDeletionRequest`:
    - the lead's name is `Deleted lead` and its email and phone are null;
    - no inquiry has a message, preferences or `savedListings`;
    - no consent has an `ipHash`;
    - the only activity is the deletion entry, and there are no tasks;
    - the subscriber and its searches are gone;
    - there is one audit row, whose `JSON.stringify(detail ?? null)` contains no `@`.
  - A second call returns `"already"` and changes nothing.
  - A request whose `leadId` is null still anonymizes the lead matched by the subscriber's email.
  - An unknown id returns `"not_found"`.
- [ ] **Step 2: Run it.** Run: `pnpm test:db tests/integration/admin-data-requests.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the module, the page and the action. The action revalidates the page.
- [ ] **Step 4: Run it, plus `pnpm typecheck`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(admin): complete data deletion requests`.

### Task 10: Dev tools, end-to-end tests, and docs

**Files:**
- Create: `src/app/admin/(protected)/dev/page.tsx`, `src/app/admin/(protected)/dev/actions.ts`
- Modify: `playwright.config.ts`. Add `ADMIN_EMAILS: "admin@example.test"` to `webServer.env`.
- Create: `tests/e2e/admin.spec.ts`
- Modify:
  - `docs/SETUP.md`: an admin section covering `ADMIN_EMAILS`, signing in through `/dev/mail`, and the fact that a hosted demo needs an email provider (D3) before anyone can sign in;
  - `IMPLEMENTATION_PLAN.md`: Phase 6 marked done, and D4 marked resolved ("No buyer accounts; admin uses emailed sign-in links");
  - `ARCHITECTURE.md` and `docs/superpowers/specs/2026-11-21-punya-homes-website-design.md` §5.1/§5.9: Auth.js replaced by in-house emailed sign-in links, with the date and reason;
  - `CLAUDE.md` Stack line: `Auth.js (admin sign-in only)` becomes `in-house emailed sign-in links (admin only)`;
  - `COMPLIANCE_CHECKLIST.md` D7: note that deletion is completed from `/admin/data-requests`.

**Interfaces:**
- Dev actions, each `isDevServer` → `requireAdmin` → work, returning a one-line result:
  - `runAlertsAction`: `runAlerts` with the same listing search the app uses, then `runOutboxNow()`. Result: `Checked N saved searches, queued M alerts.`;
  - `processOutboxAction`: `runOutboxNow()`. Result: `Sent N, retrying N, failed N.`;
  - `reseedDemoAction`: `seedDemoListings(getDb())` from `prisma/seed.ts`. Its entry point is guarded by `import.meta.url`, so importing it is safe. Result: `Seeded N demo listings.`
- **Page:** the three buttons, each with its result, and the note `Development only. These tools are not available on any hosted site.`

- [ ] **Step 1: Write `tests/e2e/admin.spec.ts`.** Desktop runs the flows. Phone and tablet run only the sign-in-page smoke test (`test.skip` otherwise).
  - **Blocked:** visiting `/admin/leads` with no cookie lands on `/admin/sign-in`.
  - **Non-admin:** submit `visitor-<unique>@example.test` and see the neutral copy. After 2 s, no mail exists for that address in `.dev-mail`. Reuse the file-reading helper pattern from `saved-and-alerts.spec.ts`, moved into `tests/e2e/helpers/mail.ts` and shared by both specs.
  - **Sign in and see a lead:**
    - submit a showing request on `/homes/demo-0001/x`, as in `details-inquiry.spec.ts`, with the name `E2E Buyer <unique>`;
    - request a link for `admin@example.test`, read the newest mail to that address, and open the link. Check the URL contains `/admin/sign-in/verify`, then press `Sign in to Punya Homes admin` and land on `/admin`;
    - open Leads, search for the unique name, open the lead, and see the showing inquiry;
    - set the status to `Contacted` and see `Status changed from New to Contacted` in the timeline;
    - open Showings and see the request.
  - **Link reuse:** opening the same verify link again and pressing the button lands on the expired message.
  - **Sign out:** this shows `You're signed out.`, and `/admin` then redirects to sign-in.
- [ ] **Step 2: Run it against a running dev server** started with `ADMIN_EMAILS=admin@example.test`. Run: `pnpm exec playwright test tests/e2e/admin.spec.ts`. Expected: FAIL only until the dev tools and config are done. If the earlier tasks are complete, the flows should pass.
- [ ] **Step 3: Implement** the dev tools page, the actions, the playwright env and the shared mail helper.
- [ ] **Step 4: Update the docs** listed above.
- [ ] **Step 5: Full verification.**
  - Stop any dev server you started, by its id, and check port 3000 is free.
  - Run: `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm build`, then `rm -rf .next/dev && pnpm test:e2e`.
  - Expected: every check passes.
- [ ] **Step 6: Commit** `test(e2e): admin flows; docs`.
