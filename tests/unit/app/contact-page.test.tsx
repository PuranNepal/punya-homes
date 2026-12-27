import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

vi.mock("@/server/settings/settings-store", async () => ({
  getSiteSettings: async () => (await import("@/config/site-defaults")).SITE_DEFAULTS,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/contact",
}));
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: vi.fn() }));
vi.mock("@/server/security/form-token", () => ({
  getSigningSecret: () => "secret",
  issueFormToken: () => "tok",
}));
vi.mock("@/server/config/env", () => ({ getEnv: () => ({ APP_MODE: "development" }) }));

import ContactPage, { metadata } from "@/app/contact/page";

const props = (sp: Record<string, string>) => ({ searchParams: Promise.resolve(sp) }) as PageProps<"/contact">;

describe("/contact", () => {
  test("default renders the contact form", async () => {
    render(await ContactPage(props({})));
    expect(screen.getByRole("heading", { level: 1, name: "Contact Punya" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Message" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Franklin" })).toHaveAttribute("href", "/homes-for-sale/franklin");
    expect(metadata.title).toBe("Contact Punya | Punya Homes");
  });

  test("?type=consultation renders the consultation form", async () => {
    render(await ContactPage(props({ type: "consultation" })));
    expect(screen.getByRole("button", { name: "Request Consultation" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Request a Buyer Consultation" })).toHaveAttribute("aria-selected", "true");
  });
});
