# Phase 5: Mortgage Calculator, About, Buy a Home, and Legal Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the seven "Coming soon" pages with a working mortgage calculator, an About Punya page, a Buy a Home guide, and four legal placeholder pages, so every page in the main navigation and footer works.

**Architecture:**
- The calculator is a pure, unit-tested function (`src/domain/mortgage.ts`) behind a client component. The page reads `?price=` on the server, validates it with Zod, and passes it in as the starting value.
- Content pages are server components. They read `getSiteSettings()` and render business details only from settings: missing details show `ToConfirm` in development and nothing in production, as the homepage already does.
- Legal pages carry a visible "Requires broker/legal review" notice in every mode. That notice is the honest state of the text until checklist items C6, D1 and D2 are signed off.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript strict, Tailwind v4, Zod 4, Vitest + Testing Library, Playwright.

**Spec:**
- `docs/superpowers/specs/2026-11-21-punya-homes-website-design.md`: §3 page table (`/buy`, `/mortgage-calculator`, `/about`, legal pages), §5.10 mortgage calculator, §8 build order item 5.
- `docs/superpowers/specs/owner-website-spec-2026-11-21.md`: §7 Mortgage calculator, §8 About Punya page.
- Contact (also in §8 item 5) was completed in Phase 3. This phase only adds its meta description.

## Global Constraints

- CLAUDE.md non-negotiables apply. In particular, never invent credentials, achievements, years of experience, sales volume, testimonials, phone numbers, emails or addresses, and never claim regulatory compliance (say "designed with … in mind").
- **Calculator copy:**
  - Every output number is labeled `Estimated`.
  - Disclaimer, verbatim: `Estimates only. This is not a loan offer, pre-approval, or financing commitment. Consult a licensed lender for actual terms.`
  - The interest rate field's help text, verbatim: `Example rate only, not a current market rate. Enter the rate a lender quotes you.`
- **Calculator inputs and defaults** (from spec §5.10):
  - home price `400000` (or a valid `?price=`);
  - down payment `20` % (toggle `$`/`%`);
  - rate `6.5` %;
  - term `30` years (choices 15/20/30 or Custom 1–40);
  - property tax `0.7` % per year (toggle annual `$`/`%`);
  - homeowners insurance `1800` $ per year;
  - HOA `0` $ per month;
  - mortgage insurance `0.5` % of the loan per year (toggle monthly `$`/annual `%`).
  - The mortgage insurance field shows only when the down payment is under 20%. At 20% or more it counts as 0.
- **Calculator limits:** price 0–100,000,000; rate 0–30; custom term 1–40 years; money fields 0–1,000,000; percentage fields 0–100 (tax and mortgage insurance) or 0–100 of price (down payment).
- **Review notices:**
  - Legal pages show the banner `Requires broker/legal review` in every mode.
  - Buy a Home shows `Placeholder copy — requires owner and broker review` in every mode.
  - About shows `ToConfirm` placeholders only in development (existing component).
- Accessibility statement target: `WCAG 2.2 AA` (matches checklist C5). The wording is "designed with … in mind", never "conforms".
- Every page sets a `title` and a `description` in its metadata. Titles use the existing pattern `"<Page> | Punya Homes"`.

## Review Focus

1. **Half-typed or odd input in the calculator.** An empty field, `1,200`, `$400,000`, a lone `.` or a negative number never shows `NaN`, `Infinity` or a negative payment. The field shows its error, and the outputs show `—` until every field is valid. Tests are in Tasks 1 and 2.
2. **Down payment equal to or above the price** (100%, or `$` more than the price). The `$` case is a field error. At 100% the loan is 0, P&I is 0, and mortgage insurance is hidden. Tests are in Tasks 1 and 2.
3. **0% interest.** P&I is loan ÷ months, with no division by zero. Test in Task 1.
4. **A bad `?price=`** (`abc`, `-5`, `1e12`, missing) falls back to 400,000 without an error page. Test in Task 2.
5. **Placeholder content looking like fact in production.** With `APP_MODE=production`, About shows no `[TO CONFIRM` markers and invents no biography. The legal and guide review notices are still shown. Tests are in Tasks 3 and 4.

---

### Task 1: Mortgage math

**Files:**
- Create: `src/domain/mortgage.ts`
- Test: `tests/unit/domain/mortgage.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type AmountOrPercent = { mode: "amount" | "percent"; value: number };
  export type MortgageInput = {
    price: number;
    down: AmountOrPercent;            // amount in $, or % of price
    ratePercent: number;              // annual
    termYears: number;
    propertyTax: AmountOrPercent;     // annual $, or annual % of price
    insuranceAnnual: number;
    hoaMonthly: number;
    mortgageInsurance: AmountOrPercent; // "amount" = monthly $, "percent" = annual % of loan
  };
  export type MortgageBreakdown = {
    loanAmount: number; downPaymentAmount: number; downPaymentPercent: number;
    principalAndInterest: number; propertyTax: number; insurance: number; hoa: number;
    mortgageInsurance: number; total: number;   // all monthly, rounded to cents
    mortgageInsuranceApplies: boolean;          // downPaymentPercent < 20
  };
  export const MORTGAGE_DEFAULTS: MortgageInput;  // values from Global Constraints
  export const mortgageInputSchema: z.ZodType<MortgageInput>; // limits from Global Constraints
  export function calculateMortgage(input: MortgageInput): MortgageBreakdown;
  export function parseMoneyInput(raw: string): number | null; // "$1,200.50" → 1200.5; "", ".", "abc", "-3" → null
  ```

- [ ] **Step 1: Write the failing tests** (`describe("calculateMortgage")` and `describe("parseMoneyInput")`):
  - `300,000` loan at `6%` for 30 years → P&I `1798.65`; at 15 years → `2531.57`;
  - `0%` rate, 360,000 loan, 30 years → P&I `1000`;
  - price 400,000 at 20% down → loan `320000`, `mortgageInsuranceApplies` false, `mortgageInsurance` 0, even when an MI value is supplied;
  - 10% down at 0.5% annual MI → MI is `loan × 0.005 / 12` rounded to cents; MI as `{amount, 95}` → `95`;
  - tax `{percent, 0.7}` on 400,000 → `233.33`; `{amount, 3000}` → `250`;
  - `total` equals the sum of the five monthly parts (to the cent);
  - down 100% → loan 0, P&I 0, total = tax + insurance + HOA;
  - `mortgageInputSchema` rejects a down payment amount above the price, rate 31, term 0 and term 41, and a negative HOA;
  - `parseMoneyInput`: `"$400,000"` → 400000, `"1,200.5"` → 1200.5, `""`, `"."`, `"abc"`, `"-5"`, `"1e5"` → null.
- [ ] **Step 2:** Run `pnpm exec vitest run tests/unit/domain/mortgage.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** in `src/domain/mortgage.ts`:
  - Use standard amortization, `P·r / (1 − (1+r)^−n)` with `r = rate/12/100` and `n = years·12`, falling back to `P/n` when `r = 0`.
  - Round each monthly part to cents with `Math.round(x·100)/100`, and make `total` the sum of the rounded parts.
  - Use a pure module with no React.
- [ ] **Step 4:** Run the tests again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mortgage): payment estimate math`.

### Task 2: Mortgage calculator page

**Files:**
- Create: `src/components/mortgage/MortgageCalculator.tsx` ("use client"), `src/components/mortgage/BreakdownBar.tsx`
- Modify: `src/app/mortgage-calculator/page.tsx`
- Test: `tests/unit/components/mortgage/mortgage-calculator.test.tsx`, `tests/unit/app/mortgage-page.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`calculateMortgage`, `mortgageInputSchema`, `MORTGAGE_DEFAULTS`, `parseMoneyInput`).
- Produces:
  - `MortgageCalculator({ initialPrice }: { initialPrice: number })`;
  - `BreakdownBar({ parts }: { parts: { label: string; amount: number }[] })`. The bar is `aria-hidden`; the list of amounts next to it is the accessible version.
  - `export function priceFromParam(value: string | string[] | undefined): number` in the page module, returning a valid price or `400000`.

- [ ] **Step 1: Write the failing tests:**
  - **Component:**
    - The default render shows `Estimated monthly payment` with a total, and every output row label begins with `Estimated`.
    - The disclaimer and the rate help text are present verbatim.
    - Typing `$500,000` into Home price updates the total.
    - Clearing Home price shows `Please enter a home price.` and the outputs show `—`.
    - Down payment `10` % shows the Mortgage insurance field, and `20` % hides it.
    - Switching down payment `%`→`$` keeps the same dollar amount (20% of 400,000 → `80,000`).
    - Choosing term `Custom` shows a Years field; `0` is an error.
    - A down payment in `$` above the price shows `Down payment can't be more than the home price.`
  - **Page:**
    - `priceFromParam("350000")` → 350000.
    - `"abc"`, `"-5"`, `"1e12"`, `undefined` and `["1","2"]` all → 400000.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Keep each field's raw text in state and parse it with `parseMoneyInput`. Validate the whole input with `mortgageInputSchema.safeParse` and map each issue to its field's message.
  - Labels: `Home price`, `Down payment`, `Interest rate`, `Loan term`, `Property tax`, `Homeowners insurance`, `HOA dues`, `Mortgage insurance`.
  - Use `inputMode="decimal"`. The `$`/`%` toggles are two-option radio groups. Every error is linked with `aria-describedby`, and the outputs are in an `aria-live="polite"` region.
  - Page metadata: title `Mortgage Calculator | Punya Homes`, description `Estimate a monthly mortgage payment for a home in Middle Tennessee, including taxes, insurance, and HOA dues.`
  - The page heading is `Mortgage Calculator`, and the page links to `/contact?type=consultation` with the text `Talk with Punya about buying`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mortgage): calculator page`.

### Task 3: About Punya

**Files:**
- Modify: `src/config/site-defaults.ts` (add `about`), `src/app/about/page.tsx`
- Create: `src/components/about/AboutSections.tsx`
- Test: `tests/unit/components/about/about-sections.test.tsx`

**Interfaces:**
- Produces:
  - `SiteSettings.about: { introduction: string | null; portraitUrl: string | null; portraitAlt: string | null }`, all `null` in `SITE_DEFAULTS`.
  - `AboutSections({ settings, showPlaceholders }: { settings: SiteSettings; showPlaceholders: boolean })`.

- [ ] **Step 1: Write the failing tests** (render with `SITE_DEFAULTS`):
  - The heading shows `Punya Nepal`, `REALTOR®` and `Realty ONE Group Music City`.
  - Sections have the headings `Introduction`, `Service areas`, `Buyer representation`, `Homebuying help` and `Contact`.
  - `Service areas` lists every market name, each linking to `/homes-for-sale/{slug}`.
  - Contact links to `/contact` and `/contact?type=consultation`. Agent phone and email are shown only when set.
  - With `showPlaceholders: true`, the introduction and portrait each show `[TO CONFIRM: …]`.
  - With `showPlaceholders: false`, there is no `[TO CONFIRM` text and no portrait element.
  - With `portraitUrl` set, an `img` uses `portraitAlt`, falling back to `Portrait of Punya Nepal`.
  - With `introduction` set, the introduction text renders.
  - A fixed-text guard: the rendered text never contains `years of experience`, `award`, `top producer`, `#1` or `testimonial` (case-insensitive).
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Buyer representation and Homebuying help use service descriptions only, in the style of `WhyPunya`'s `POINTS`.
  - Metadata: title `About Punya | Punya Homes`, description `Punya Nepal, REALTOR® with Realty ONE Group Music City, helps buyers find homes across Middle Tennessee.`
  - The page passes `showPlaceholders = getEnv().APP_MODE === "development"`.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(about): About Punya page`.

### Task 4: Buy a Home guide and legal placeholder pages

**Files:**
- Create: `src/components/compliance/ReviewNotice.tsx`, `src/content/legal.ts` (page copy as data), `src/components/content/ContentPage.tsx`
- Modify: `src/app/buy/page.tsx`, `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/app/fair-housing/page.tsx`, `src/app/accessibility/page.tsx`, `src/app/contact/page.tsx` (description only)
- Delete: `src/components/layout/ComingSoon.tsx` (no remaining users)
- Test: `tests/unit/components/content/content-pages.test.tsx`

**Interfaces:**
- Produces:
  - `ReviewNotice({ children }: { children: string })`: a `role="note"` banner.
  - `ContentPage({ title, notice, sections })` with `sections: { heading: string; body: string[] }[]`.

- [ ] **Step 1: Write the failing tests:**
  - Each legal page renders the `Requires broker/legal review` notice, an `h1` (`Privacy Policy`, `Terms of Use`, `Fair Housing`, `Accessibility`) and at least one section.
  - **Privacy page:** a section names each kind of data the site actually stores:
    - inquiry contact details and messages;
    - saved searches and alert settings;
    - consent records;
    - a hashed IP address for spam protection;
    - saved homes kept only in the visitor's browser.
    - It also says how to ask for deletion: the `Delete my information` link in alert emails, or `/contact`.
  - **Fair housing page:** includes `settings.fairHousingStatement`.
  - **Accessibility page:** contains `designed with WCAG 2.2 AA in mind` and a link to `/contact`, and does not contain `conforms` or `compliant`.
  - **Buy a Home:**
    - shows `Placeholder copy — requires owner and broker review`;
    - has ordered steps `Talk with Punya`, `Get pre-approved by a lender`, `Search and tour homes`, `Make an offer`, `Inspections and appraisal`, `Closing`;
    - links to `/contact?type=consultation`, `/mortgage-calculator` and `/search`.
  - The rendered text never contains `compliant`, `guarantee` or `certified` (case-insensitive).
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Write the copy in `src/content/legal.ts`: plain, short, describing only what the site does today.
  - The buyer representation step says Punya will explain the buyer representation agreement and its terms before showings, and makes no legal claim about requirements (decision D14 is still open).
  - Each page has a `description` in its metadata.
  - Contact gets the description `Send Punya Nepal a message or request a buyer consultation.`
- [ ] **Step 4:** Run the tests, then run `pnpm exec vitest run` to make sure nothing still imports `ComingSoon`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(content): Buy a Home guide and legal placeholder pages`.

### Task 5: End-to-end tests, docs, and full verification

**Files:**
- Create: `tests/e2e/content-and-calculator.spec.ts`
- Modify:
  - `IMPLEMENTATION_PLAN.md`: renumber the phase list to match the design spec §8. Phase 4 = saved homes and alerts (done), Phase 5 = this plan, and the later phases keep their content. Replace the stale "Phase 5: Buyer accounts" block.
  - `COMPLIANCE_CHECKLIST.md`: under C6, D1 and D2, note that placeholder pages exist at `/accessibility`, `/privacy` and `/terms` and show the review banner.
  - `docs/SETUP.md`: add a short "Pages with placeholder copy" list.

- [ ] **Step 1: Write e2e tests** (all projects):
  - **Every nav and footer link works:** for each of `/`, `/search`, `/buy`, `/mortgage-calculator`, `/about`, `/contact`, `/privacy`, `/terms`, `/fair-housing` and `/accessibility`, the page has an `h1`, shows no `This page is coming in a later build phase.`, and has a non-empty meta description.
  - **Calculator from a listing:** open `/homes/demo-0001/x` → `Estimate payment` → the calculator's Home price equals that listing's price → change the rate to `7` → the estimated total changes.
  - **Calculator with bad input:** `/mortgage-calculator?price=abc` shows Home price `400,000`. Clearing it shows the error, and the outputs show `—`.
  - **Phone only:** the calculator fits the viewport without horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`).
- [ ] **Step 2:** Stop any dev server, then run `pnpm lint && pnpm typecheck && pnpm test && pnpm test:db && pnpm build`, then remove `.next/dev`, then `pnpm test:e2e`. Expected: all succeed.
- [ ] **Step 3: Commit** `test(e2e): content pages and calculator; docs`.

---

## Phase 5 exit (report to owner)

Run the app, check for errors, run all tests, and report what was completed and what remains.

**Still needed from the owner before launch:**
- portrait and bio (D13);
- brokerage phone (D10);
- agent phone and email;
- broker or attorney review of the legal pages and the Buy a Home copy.

Phase 6 is the admin dashboard and lead management. When this phase is merged, push `main` to GitHub. Wait for the owner's approval before writing the Phase 6 plan.
