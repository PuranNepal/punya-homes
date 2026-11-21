import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { ListingCard } from "@/components/listings/ListingCard";
import { MARKETS } from "@/config/markets";
import { formatStatus, listingPath } from "@/domain/format";
import type { Listing } from "@/domain/listing";
import { generateDemoListings } from "@/server/listings/mock/generate";

const all = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
const house = all.find((l) => l.propertyType === "single_family")!;
const land = all.find((l) => l.propertyType === "land")!;

describe("ListingCard", () => {
  test("demo listing shows DEMO badge, status, and details link", () => {
    render(<ListingCard listing={house} />);
    expect(screen.getByText("DEMO")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /View Details/ })).toHaveAttribute("href", listingPath(house));
    expect(screen.getByText(formatStatus(house.status))).toBeInTheDocument();
  });

  test("missing price and sqft render without junk values", () => {
    const sparse: Listing = { ...house, price: null, sqft: undefined };
    const { container } = render(<ListingCard listing={sparse} />);
    expect(container).toHaveTextContent("Price not available");
    expect(container.textContent).not.toMatch(/NaN|null|undefined|\b0 sq ft/);
  });

  test("land shows no beds or baths", () => {
    const { container } = render(<ListingCard listing={land} />);
    expect(container.textContent).not.toMatch(/\bbd\b|\bba\b/);
    expect(container).toHaveTextContent("Land");
  });

  test("withheld address is not shown", () => {
    const hidden: Listing = { ...house, address: { ...house.address, displayAddress: false } };
    const { container } = render(<ListingCard listing={hidden} />);
    expect(container).toHaveTextContent("Address withheld");
    expect(container).not.toHaveTextContent(house.address.line1);
  });
});
