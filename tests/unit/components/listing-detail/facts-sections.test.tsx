import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { DetailSections } from "@/components/listing-detail/DetailSections";
import { FactsGrid } from "@/components/listing-detail/FactsGrid";
import { MARKETS } from "@/config/markets";
import type { Listing } from "@/domain/listing";
import { generateDemoListings } from "@/server/listings/mock/generate";

const all = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
const house = all.find((l) => l.propertyType === "single_family")!;
const land = all.find((l) => l.propertyType === "land")!;

describe("FactsGrid", () => {
  test("land has no bedrooms or bathrooms rows and no junk values", () => {
    const { container } = render(<FactsGrid listing={land} />);
    expect(screen.queryByText("Bedrooms")).not.toBeInTheDocument();
    expect(screen.queryByText("Bathrooms")).not.toBeInTheDocument();
    expect(screen.getByText("Property type")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/NaN|null|undefined/);
  });

  test("house shows its facts, including lot size in acres", () => {
    const listing: Listing = { ...house, lotSizeAcres: 0.25 };
    render(<FactsGrid listing={listing} />);
    expect(screen.getByText("Bedrooms")).toBeInTheDocument();
    expect(screen.getByText("0.25 acres")).toBeInTheDocument();
  });

  test("omits facts that do not exist", () => {
    const sparse: Listing = { ...house, yearBuilt: undefined, daysOnMarket: undefined, price: null };
    render(<FactsGrid listing={sparse} />);
    expect(screen.queryByText("Year built")).not.toBeInTheDocument();
    expect(screen.queryByText("Days on market")).not.toBeInTheDocument();
    expect(screen.queryByText("Price")).not.toBeInTheDocument();
  });
});

describe("DetailSections", () => {
  test("no Schools heading when schools are undefined", () => {
    render(<DetailSections listing={{ ...house, schools: undefined }} />);
    expect(screen.queryByRole("heading", { name: "Schools" })).not.toBeInTheDocument();
  });

  test("shows attribution, MLS number, and the payment estimate link", () => {
    const listing: Listing = { ...house, price: 400000 };
    const { container } = render(<DetailSections listing={listing} />);
    expect(container).toHaveTextContent(listing.attribution.sourceName);
    expect(screen.getByRole("link", { name: "Estimate payment" })).toHaveAttribute(
      "href",
      "/mortgage-calculator?price=400000",
    );
  });

  test("MLS #DEMO-0001 is shown for the first demo listing", () => {
    render(<DetailSections listing={all[0]!} />);
    expect(screen.getByText(/MLS #DEMO-0001/)).toBeInTheDocument();
  });

  test("no courtesy line without a listing office", () => {
    const listing: Listing = { ...house, attribution: { sourceName: "Demo data" } };
    const { container } = render(<DetailSections listing={listing} />);
    expect(container.textContent).not.toContain("Listing courtesy of");
    expect(container).toHaveTextContent("Demo data");
  });

  test("courtesy line names the listing office", () => {
    const listing: Listing = { ...house, attribution: { sourceName: "Demo data", listingOfficeName: "Acme Realty" } };
    render(<DetailSections listing={listing} />);
    expect(screen.getByText("Listing courtesy of Acme Realty")).toBeInTheDocument();
  });

  test("HOA and taxes are formatted, and omitted when absent", () => {
    const withFees: Listing = { ...house, hoaFeeMonthly: 150, taxAnnual: 3200 };
    const { unmount } = render(<DetailSections listing={withFees} />);
    expect(screen.getByText("$150 / month")).toBeInTheDocument();
    expect(screen.getByText("$3,200 / year (estimate from listing data)")).toBeInTheDocument();
    unmount();
    render(<DetailSections listing={{ ...house, hoaFeeMonthly: undefined, taxAnnual: undefined }} />);
    expect(screen.queryByRole("heading", { name: "HOA" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Property taxes" })).not.toBeInTheDocument();
  });

  test("no estimate link without a price", () => {
    render(<DetailSections listing={{ ...house, price: null }} />);
    expect(screen.queryByRole("link", { name: "Estimate payment" })).not.toBeInTheDocument();
  });
});
