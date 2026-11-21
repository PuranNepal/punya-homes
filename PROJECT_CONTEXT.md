# Punya Homes — Project Context

> **Superseded where it conflicts:** the approved design in [docs/superpowers/specs/2026-11-21-punya-homes-website-design.md](docs/superpowers/specs/2026-11-21-punya-homes-website-design.md) is authoritative (no buyer accounts, `PROPERTY_DATA_PROVIDER`, 120 demo listings, phases in its §5.14).

> Status: **Planning (Phase 0)**. No application code exists yet. Nothing is deployed.
> Last updated: 2026-11-21

## 1. What this project is

A buyer-focused real estate website for **Punya Nepal, REALTOR®**, a real estate professional affiliated with **Realty ONE Group Music City**, serving Middle Tennessee.

The site exists to:

- Let prospective buyers search eligible residential listings (from an authorized Realtracs IDX feed, after approval).
- Show detailed property information.
- Turn visitors into buyer clients through inquiries, showing requests, consultation requests, saved searches, favorites, and (later) property alerts.
- Build the "Punya Homes" brand **as a team or marketing name operating under Realty ONE Group Music City**, not as a separate brokerage.

It is a lead-generation website. It does not replace the MLS.

## 2. Business owner

| Item | Value | Status |
|---|---|---|
| Agent licensed name | Punya Nepal | Confirm the exact name as it appears on the TREC license |
| Title | REALTOR® / Real Estate Professional | Use REALTOR® only while the agent is a current NAR member |
| Brokerage | Realty ONE Group Music City | Confirm the exact registered firm name with TREC |
| Brokerage phone | **Not yet provided** | Required before launch. Never invent it. |
| Brokerage address | **Not yet provided** | Confirm whether it is required on the site |
| Agent phone / email | **Not yet provided** | Needed for contact features |
| Brand name | Punya Homes (working name) | Subject to principal broker approval |
| Domain | To be selected | Unresolved |
| Primary market | Middle Tennessee | Confirmed |

## 3. Target markets

Nashville, Antioch, La Vergne, Smyrna, Murfreesboro, Franklin, Brentwood, Bellevue, Madison, Hermitage, Mount Juliet, Hendersonville, Goodlettsville, Nolensville, Spring Hill, Columbia, Lebanon, plus other Middle Tennessee locations supported by the Realtracs IDX feed.

Markets are **data, not code**: they live in configuration/database records so new areas can be added without architectural changes.

## 4. Operating modes

| Mode | Purpose | Listing data | Public? |
|---|---|---|---|
| **A: Development** | Private build and testing | Fictional demo listings from `MockPropertyProvider` | Never |
| **B: Production** | Authorized public operation | Authorized Realtracs IDX provider | Only after broker approval and IDX authorization |

Switching modes is done through configuration (environment variables plus a redeploy or restart), **not code changes**. See [ARCHITECTURE.md](ARCHITECTURE.md).

## 5. Current state of the repository (inspected 2026-11-21)

- `C:\Users\andre\projects\punya-homes` was an empty Git repository: an unborn `main` branch, no commits, no remote.
- No existing code, configuration, dependencies, or assets.
- Planning work is on the branch `docs/project-planning`.
- Local tooling found: Node.js 24.22.0, npm 11.19.1, pnpm 11.25.0, Docker 29.6.2. PostgreSQL is not installed locally, so the dev database will run in Docker.

## 6. Assumptions

These are working assumptions. Each one must be confirmed or corrected.

1. Punya Nepal holds an active Tennessee license affiliated with Realty ONE Group Music City, and is an NAR member (needed to use REALTOR®).
2. The principal broker will review and approve the brand, site content, and any IDX arrangement before launch.
3. IDX access will come through a **third-party IDX vendor** approved by Realtracs, or through a Realtracs-provided option. We do not yet know whether that will be a data API or embedded widgets. The architecture supports both.
4. No IDX credentials, CRM credentials, or paid services exist yet. None will be bought without explicit approval.
5. The first phase is **buyers only**. Seller and home-valuation features are out of scope unless requested.
6. The site is English-only at first. The architecture leaves room for more languages (for example Nepali or Spanish) if desired.
7. The hosting budget is small. Free or low-cost tiers are preferred until launch.
8. The development database holds only fictional or test data, never real buyer information.
9. Listing photos in development are locally generated placeholders. No stock or real listing photos are used without a license.
10. Accessibility target is WCAG 2.2 AA, a best practice that also reduces legal risk.

## 7. Out of scope (for now)

- Running or claiming to be a brokerage.
- Scraping any listing site (Realtracs, Zillow, Realtor.com, or others).
- Automated SMS or phone outreach.
- Testimonials, sales statistics, or "sold" claims. These are added only from real, verified, broker-approved content.
- Seller tools, home valuations (AVM), and transaction management. (A clearly labeled mortgage *estimate* calculator is in scope; see the design doc.)
- Buyer accounts with passwords or phone sign-in (design §4.2).

## 8. Related documents

- [CLAUDE.md](CLAUDE.md): permanent development rules
- [ARCHITECTURE.md](ARCHITECTURE.md): technical architecture
- [IDX_INTEGRATION.md](IDX_INTEGRATION.md): IDX abstraction and what is needed after authorization
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md): phased plan, open decisions
- [COMPLIANCE_CHECKLIST.md](COMPLIANCE_CHECKLIST.md): items to verify before launch
