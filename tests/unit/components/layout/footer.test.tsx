import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Footer } from "@/components/layout/Footer";
import { SITE_DEFAULTS } from "@/config/site-defaults";

describe("Footer", () => {
  test("legal links have exact hrefs", () => {
    render(<Footer settings={SITE_DEFAULTS} showPlaceholders={false} showIdxDisclaimer={false} />);
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms of Use" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Fair Housing" })).toHaveAttribute("href", "/fair-housing");
    expect(screen.getByRole("link", { name: "Accessibility" })).toHaveAttribute("href", "/accessibility");
  });

  test("no mailto link when agent email is not set", () => {
    const { container } = render(
      <Footer settings={SITE_DEFAULTS} showPlaceholders={false} showIdxDisclaimer={false} />,
    );
    expect(container.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  test("shows brokerage name and equal housing statement", () => {
    const { container } = render(
      <Footer settings={SITE_DEFAULTS} showPlaceholders={false} showIdxDisclaimer={false} />,
    );
    expect(container).toHaveTextContent("Realty ONE Group Music City");
    expect(container).toHaveTextContent("Equal Housing Opportunity");
  });

  test("IDX disclaimer appears only when requested and present", () => {
    const settings = { ...SITE_DEFAULTS, idxDisclaimerText: "Sample IDX disclaimer text" };
    const { container, rerender } = render(
      <Footer settings={settings} showPlaceholders={false} showIdxDisclaimer={false} />,
    );
    expect(container).not.toHaveTextContent("Sample IDX disclaimer text");
    rerender(<Footer settings={settings} showPlaceholders={false} showIdxDisclaimer />);
    expect(container).toHaveTextContent("Sample IDX disclaimer text");
  });
});
