# Punya Homes — Compliance Checklist

> **This is not legal advice, and it does not show that the site is compliant.** It lists items to **verify** with the principal broker, the Tennessee Real Estate Commission (TREC), Realtracs, the selected IDX vendor, and (where appropriate) an attorney. Rules change, so verify current versions before launch.
>
> Legend: ☐ not done · ◐ built, pending verification · ☑ verified (record who verified and when)

## A. Tennessee real estate advertising (TREC)

Primary reference to review: the TREC rules on advertising, which we believe are Tenn. Comp. R. & Regs. 1260-02-.12, including any internet and social media provisions. **Confirm the current rule text.**

| # | Item | Status | Verified by / date |
|---|---|---|---|
| A1 | Brokerage name shown exactly as registered with TREC | ☐ | |
| A2 | Brokerage telephone number shown as registered with TREC | ☐ | |
| A3 | Agent name shown as licensed | ☐ | |
| A4 | Brokerage identification meets current **prominence** requirements relative to the agent name and the "Punya Homes" brand (size and placement) | ☐ | |
| A5 | Brokerage ID appears on every page or advertisement where the rule requires it (including email templates and social share images) | ☐ | |
| A6 | Nothing implies Punya Homes is a separate brokerage (no "Punya Homes Realty", "brokerage", or "firm" wording; no separate license claims) | ☐ | |
| A7 | Team or brand name usage approved by the principal broker, and any TREC team-name rules followed | ☐ | |
| A8 | Principal broker has approved all advertising content before publication | ☐ | |
| A9 | No misleading statements: no fake testimonials, invented statistics, or unverifiable "#1" claims | ☐ | |
| A10 | REALTOR® used correctly (agent is a current member; trademark capitalized and used per NAR rules) | ☐ | |
| A11 | Realty ONE Group brand and trademark guidelines followed (logo use, required wording) | ☐ | |

## B. Realtracs IDX and vendor agreement

| # | Item | Status | Verified by / date |
|---|---|---|---|
| B1 | Signed IDX agreement(s) in place; site domain(s) approved | ☐ | |
| B2 | Data comes only through an authorized vendor or feed; no scraping anywhere | ◐ (by design) | |
| B3 | Required IDX disclaimer text displayed in the required places | ☐ | |
| B4 | Listing attribution (listing brokerage, agent if required) shown in the required format and size | ☐ | |
| B5 | MLS/IDX logo or icon used as required | ☐ | |
| B6 | "Last updated" or data-freshness notice, if required | ☐ | |
| B7 | Refresh interval meets requirements | ☐ | |
| B8 | Caching and retention limits honored | ☐ | |
| B9 | Only permitted statuses and fields displayed; confidential fields hidden | ☐ | |
| B10 | Seller IDX opt-outs and address-display opt-outs honored | ☐ | |
| B11 | Listing photos used only as licensed through the feed; no other photo sources | ☐ | |
| B12 | Rules about registration walls, comments, and AVMs followed | ☐ | |
| B13 | MLS data-security requirements met (credential storage, access controls) | ☐ | |
| B14 | All demo listings removed from or unreachable in production | ☐ | |
| B15 | Integration tested against the real provider and reviewed against the agreement | ☐ | |

## C. Fair housing and accessibility

| # | Item | Status | Verified by / date |
|---|---|---|---|
| C1 | Equal Housing Opportunity logo or statement displayed | ☐ | |
| C2 | No language or filters that indicate preference or discrimination based on protected classes (federal Fair Housing Act and the Tennessee Human Rights Act) | ☐ | |
| C3 | No "steering" content, for example neighborhood descriptions referring to demographics. School data, if shown, comes from neutral sources with links. | ☐ | |
| C4 | Images and marketing reviewed for fair housing issues | ☐ | |
| C5 | Accessibility: WCAG 2.2 AA target, keyboard navigation, alt text, contrast, form labels; automated axe checks plus a manual review | ☐ | |
| C6 | Accessibility statement with a contact method | ☐ | Draft at `/accessibility`, marked "Requires broker/legal review" |

## D. Privacy, consent, and communications

| # | Item | Status | Verified by / date |
|---|---|---|---|
| D1 | Privacy policy reviewed by broker or attorney; describes data collected, use, sharing (CRM, email provider), retention, and deletion | ☐ | Draft at `/privacy`, marked "Requires broker/legal review"; sharing and retention sections still to be written |
| D2 | Terms of use reviewed | ☐ | Draft at `/terms`, marked "Requires broker/legal review" |
| D3 | Forms collect only necessary data | ◐ (by design) | |
| D4 | Marketing consent is opt-in, unchecked by default, and recorded with the consent-text version and a timestamp | ◐ (by design) | |
| D5 | Commercial email complies with CAN-SPAM (identification, physical address, working unsubscribe) | ☐ | |
| D6 | **No SMS or auto-dialed calls** without an approved provider and TCPA-compliant written consent. Currently disabled. | ◐ | |
| D7 | Data deletion and export workflow works and is documented | ☐ | Deletion is completed by the admin from `/admin/data-requests` (anonymizes the lead and removes saved searches and the alert subscriber). Export is not built. Pending verification |
| D8 | Check applicability of the Tennessee Information Protection Act and any other state privacy laws (thresholds may not apply; confirm) | ☐ | |
| D9 | Cookie and analytics disclosures, if analytics are added | ☐ | |
| D10 | Showing-request and consultation flows describe buyer-representation agreement requirements accurately (wording approved by broker) | ☐ | |

## E. Security (pre-launch)

| # | Item | Status | Verified by / date |
|---|---|---|---|
| E1 | HTTPS everywhere, with HSTS | ☐ | |
| E2 | All secrets in the host's secret store; none in Git or client bundles (automated check) | ☐ | |
| E3 | Input validation, rate limiting, and spam protection active on all forms | ☐ | |
| E4 | Admin access is role-based and enforced on the server; admin accounts reviewed | ☐ | |
| E5 | Security headers and CSP configured | ☐ | |
| E6 | Dependency audit clean or reviewed | ☐ | |
| E7 | Database backups enabled and restore tested | ☐ | |
| E8 | Error monitoring enabled with no personal data in logs | ☐ | |

## F. Launch gate (all required)

| # | Item | Status |
|---|---|---|
| F1 | Sections A–E complete, or exceptions documented and approved by the broker | ☐ |
| F2 | Principal broker's written approval of the site obtained and stored | ☐ |
| F3 | IDX authorization confirmed and the integration verified (B1, B15) | ☐ |
| F4 | Production config validated (the app starts in `PUBLIC_ACCESS=public` without guard errors) | ☐ |
| F5 | Owner explicitly instructs: "launch" | ☐ |
