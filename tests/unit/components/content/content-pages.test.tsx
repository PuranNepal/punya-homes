import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import FairHousingPage from "@/app/fair-housing/page";
import AccessibilityPage from "@/app/accessibility/page";
import BuyPage from "@/app/buy/page";

vi.mock("@/server/settings/settings-store", () => ({ getSiteSettings: async () => SITE_DEFAULTS }));

const LEGAL = [
  ["Privacy Policy", PrivacyPage],
  ["Terms of Use", TermsPage],
  ["Fair Housing", FairHousingPage],
  ["Accessibility", AccessibilityPage],
] as const;

const BANNED = /compliant|guarantee|certified/i;

describe("legal placeholder pages", () => {
  test.each(LEGAL)("%s: review notice, heading, sections", async (title, Page) => {
    const { container } = render(await Page());
    expect(screen.getByRole("note")).toHaveTextContent("Requires broker/legal review");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(BANNED);
  });

  test("privacy names what the site stores and how to ask for deletion", async () => {
    const { container } = render(await PrivacyPage());
    const text = container.textContent ?? "";
    for (const phrase of [
      "contact details and messages",
      "saved searches and alert settings",
      "consent",
      "hashed",
      "saved homes are kept only in your browser",
      "Delete my information",
    ]) {
      expect(text.toLowerCase()).toContain(phrase.toLowerCase());
    }
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/contact")).toBe(true);
    // Nothing in the code sends data to the brokerage; only the agent is emailed.
    expect(text).not.toMatch(/shared with Punya Nepal and the brokerage/i);
  });

  test("fair housing shows the configured statement", async () => {
    render(await FairHousingPage());
    expect(screen.getByText(SITE_DEFAULTS.fairHousingStatement)).toBeInTheDocument();
  });

  test("accessibility states a target, not conformance, and gives a contact", async () => {
    const { container } = render(await AccessibilityPage());
    expect(container.textContent).toContain("designed with WCAG 2.2 AA in mind");
    expect(container.textContent).not.toMatch(/conforms|compliant/i);
    // The accessibility audit (checklist C5) is still open, so features are described as intent, not fact.
    expect(container.textContent).not.toMatch(/it can be used with a keyboard/i);
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/contact")).toBe(true);
  });
});

describe("Buy a Home", () => {
  test("review notice, ordered steps, and links", async () => {
    const { container } = render(await BuyPage());
    expect(screen.getByRole("note")).toHaveTextContent("Placeholder copy — requires owner and broker review");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Buy a Home");
    const steps = within(screen.getByRole("list", { name: "Steps to buying a home" }))
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(steps).toEqual([
      "Talk with Punya",
      "Get pre-approved by a lender",
      "Search and tour homes",
      "Make an offer",
      "Inspections and appraisal",
      "Closing",
    ]);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    for (const href of ["/contact?type=consultation", "/mortgage-calculator", "/search"]) expect(hrefs).toContain(href);
    expect(container.textContent).not.toMatch(BANNED);
  });
});
