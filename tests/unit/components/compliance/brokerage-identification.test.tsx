import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { BrokerageIdentification } from "@/components/compliance/BrokerageIdentification";
import { SITE_DEFAULTS } from "@/config/site-defaults";

describe("BrokerageIdentification", () => {
  test("shows agent, brokerage, and phone placeholder in development", () => {
    const { container } = render(
      <BrokerageIdentification settings={SITE_DEFAULTS} showPlaceholders variant="bar" />,
    );
    expect(container).toHaveTextContent("Punya Nepal");
    expect(container).toHaveTextContent("Realty ONE Group Music City");
    expect(container).toHaveTextContent("[TO CONFIRM: brokerage phone]");
  });

  test("hides placeholder and phone link when placeholders are off", () => {
    const { container } = render(
      <BrokerageIdentification settings={SITE_DEFAULTS} showPlaceholders={false} variant="bar" />,
    );
    expect(container).not.toHaveTextContent("TO CONFIRM");
    expect(container.querySelector('a[href^="tel:"]')).toBeNull();
  });

  test("phone renders as a tel: link with digits only", () => {
    render(
      <BrokerageIdentification
        settings={{ ...SITE_DEFAULTS, brokeragePhone: "(615) 555-0100" }}
        showPlaceholders={false}
        variant="footer"
      />,
    );
    expect(screen.getByRole("link", { name: /\(615\) 555-0100/ })).toHaveAttribute(
      "href",
      "tel:6155550100",
    );
  });
});
