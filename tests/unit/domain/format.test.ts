import { describe, expect, test } from "vitest";
import {
  formatBaths,
  formatBeds,
  formatPrice,
  formatPropertyType,
  formatSqft,
  formatStatus,
  listingPath,
  listingSlug,
} from "@/domain/format";
import type { Listing } from "@/domain/listing";

describe("format", () => {
  test("price", () => {
    expect(formatPrice(425000)).toBe("$425,000");
    expect(formatPrice(null)).toBe("Price not available");
  });

  test("baths", () => {
    expect(formatBaths(2, 1)).toBe("2.5 ba");
    expect(formatBaths(3, 0)).toBe("3 ba");
    expect(formatBaths(2, undefined)).toBe("2 ba");
    expect(formatBaths(undefined, undefined)).toBeNull();
  });

  test("sqft", () => {
    expect(formatSqft(1850)).toBe("1,850 sq ft");
    expect(formatSqft(undefined)).toBeNull();
  });

  test("property type labels", () => {
    expect(formatPropertyType("single_family")).toBe("Single-family");
    expect(formatPropertyType("townhome")).toBe("Townhome");
    expect(formatPropertyType("condo")).toBe("Condominium");
    expect(formatPropertyType("multi_family")).toBe("Multifamily");
    expect(formatPropertyType("land")).toBe("Land");
  });

  test("status labels", () => {
    expect(formatStatus("under_contract")).toBe("Under Contract");
    expect(formatStatus("active")).toBe("Active");
  });

  test("listing path slug", () => {
    const listing = {
      ref: { providerKey: "mock", listingId: "demo-0001" },
      address: { line1: "123 Lanternbrook Way", city: "Franklin", state: "TN", postalCode: "37064", displayAddress: true },
    } as Listing;
    expect(listingPath(listing)).toBe("/homes/demo-0001/123-lanternbrook-way-franklin");
  });

  test("listing path omits a withheld address", () => {
    const listing = {
      ref: { providerKey: "mock", listingId: "demo-0002" },
      address: { line1: "9 Secret Rd", city: "Mount Juliet", state: "TN", postalCode: "37122", displayAddress: false },
    } as Listing;
    expect(listingPath(listing)).toBe("/homes/demo-0002/mount-juliet");
  });

  test("listing path encodes an id containing a slash", () => {
    const listing = {
      ref: { providerKey: "mock", listingId: "a/b" },
      address: { line1: "1 Main St", city: "Franklin", state: "TN", postalCode: "37064", displayAddress: true },
    } as Listing;
    expect(listingPath(listing)).toBe("/homes/a%2Fb/1-main-st-franklin");
    expect(listingSlug(listing)).toBe("1-main-st-franklin");
  });
});

describe("zero means unknown (IDX feeds often send 0)", () => {
  test("zero price", () => {
    expect(formatPrice(0)).toBe("Price not available");
  });

  test("zero sqft", () => {
    expect(formatSqft(0)).toBeNull();
  });

  test("zero beds is a studio", () => {
    expect(formatBeds(0)).toBe("Studio");
  });

  test("zero baths", () => {
    expect(formatBaths(0, 0)).toBeNull();
  });
});
