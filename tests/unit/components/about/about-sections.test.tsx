import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { AboutSections } from "@/components/about/AboutSections";
import { SITE_DEFAULTS, type SiteSettings } from "@/config/site-defaults";

const settings = (over: Partial<SiteSettings> = {}, about: Partial<SiteSettings["about"]> = {}): SiteSettings => ({
  ...SITE_DEFAULTS,
  ...over,
  about: { ...SITE_DEFAULTS.about, ...about },
});

describe("AboutSections", () => {
  test("names the agent, title, and brokerage", () => {
    render(<AboutSections settings={settings()} showPlaceholders={false} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveTextContent("Punya Nepal");
    expect(screen.getAllByText(/REALTOR®/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Realty ONE Group Music City/).length).toBeGreaterThan(0);
  });

  test("has the five sections", () => {
    render(<AboutSections settings={settings()} showPlaceholders={false} />);
    for (const name of ["Introduction", "Service areas", "Buyer representation", "Homebuying help", "Contact"]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  test("service areas list every market with its page", () => {
    render(<AboutSections settings={settings()} showPlaceholders={false} />);
    for (const m of SITE_DEFAULTS.markets) {
      expect(screen.getByRole("link", { name: m.name })).toHaveAttribute("href", `/homes-for-sale/${m.slug}`);
    }
  });

  test("contact links; phone and email only when set", () => {
    const { unmount } = render(<AboutSections settings={settings()} showPlaceholders={false} />);
    expect(screen.getByRole("link", { name: "Send Punya a message" })).toHaveAttribute("href", "/contact");
    expect(screen.getByRole("link", { name: "Request a buyer consultation" })).toHaveAttribute("href", "/contact?type=consultation");
    expect(document.querySelector('a[href^="tel:"]')).toBeNull();
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull();
    unmount();
    render(<AboutSections settings={settings({ agentPhone: "(615) 555-0100", agentEmail: "agent@example.test" })} showPlaceholders={false} />);
    expect(document.querySelector('a[href="tel:6155550100"]')).not.toBeNull();
    expect(document.querySelector('a[href="mailto:agent@example.test"]')).not.toBeNull();
  });

  test("development shows to-confirm markers for the introduction and portrait", () => {
    render(<AboutSections settings={settings()} showPlaceholders />);
    expect(screen.getByText("[TO CONFIRM: introduction]")).toBeInTheDocument();
    expect(screen.getByText("[TO CONFIRM: professional portrait]")).toBeInTheDocument();
  });

  test("production shows no markers and no portrait when none is set", () => {
    const { container } = render(<AboutSections settings={settings()} showPlaceholders={false} />);
    expect(container.textContent).not.toContain("[TO CONFIRM");
    expect(container.querySelector("img")).toBeNull();
  });

  test("a supplied portrait and introduction render", () => {
    const { unmount } = render(
      <AboutSections settings={settings({}, { portraitUrl: "/p.jpg", introduction: "Hello from Punya." })} showPlaceholders={false} />,
    );
    expect(screen.getByRole("img", { name: "Portrait of Punya Nepal" }).getAttribute("src")).toContain("p.jpg");
    expect(screen.getByText("Hello from Punya.")).toBeInTheDocument();
    unmount();
    render(<AboutSections settings={settings({}, { portraitUrl: "/p.jpg", portraitAlt: "Punya smiling" })} showPlaceholders={false} />);
    expect(screen.getByRole("img", { name: "Punya smiling" })).toBeInTheDocument();
  });

  test("never claims achievements or testimonials", () => {
    const { container } = render(<AboutSections settings={settings()} showPlaceholders />);
    expect(container.textContent).not.toMatch(/years of experience|award|top producer|#1|testimonial/i);
  });
});
