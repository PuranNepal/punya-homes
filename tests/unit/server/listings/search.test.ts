import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import type { Listing } from "@/domain/listing";
import type { SearchCriteria } from "@/domain/search";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { buildFilterOptions, matchesCriteria, paginate, sortListings } from "@/server/listings/mock/search";

const all = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
const run = (c: SearchCriteria) => all.filter((l) => matchesCriteria(l, c, MARKETS));
const totalBaths = (l: Listing) => (l.bathsFull ?? 0) + 0.5 * (l.bathsHalf ?? 0);
const anyStatus: SearchCriteria = { statuses: ["active", "pending", "under_contract", "closed"] };

describe("matchesCriteria: each filter alone", () => {
  test.each<[string, SearchCriteria, (l: Listing) => boolean]>([
    ["q matches city", { q: "franklin" }, (l) => l.address.city === "Franklin"],
    ["q matches ZIP", { q: "37013" }, (l) => l.address.postalCode === "37013"],
    ["city slug", { city: "mount-juliet" }, (l) => l.address.city === "Mount Juliet"],
    ["min price", { minPrice: 500_000 }, (l) => (l.price ?? 0) >= 500_000],
    ["max price", { maxPrice: 300_000 }, (l) => l.price !== null && l.price <= 300_000],
    ["min beds", { minBeds: 4 }, (l) => (l.beds ?? 0) >= 4],
    ["min baths", { minBaths: 3 }, (l) => totalBaths(l) >= 3],
    ["types", { propertyTypes: ["condo"] }, (l) => l.propertyType === "condo"],
    ["min sqft", { minSqft: 3000 }, (l) => (l.sqft ?? 0) >= 3000],
    ["max sqft", { maxSqft: 1200 }, (l) => l.sqft !== undefined && l.sqft <= 1200],
    ["min lot", { minLotAcres: 1 }, (l) => (l.lotSizeAcres ?? 0) >= 1],
    ["min year", { minYearBuilt: 2015 }, (l) => (l.yearBuilt ?? 0) >= 2015],
    ["max year", { maxYearBuilt: 1980 }, (l) => l.yearBuilt !== undefined && l.yearBuilt <= 1980],
    ["garage", { minGarage: 2 }, (l) => (l.garageSpaces ?? 0) >= 2],
    ["new construction", { newConstruction: true }, (l) => l.newConstruction === true],
    ["max HOA", { maxHoa: 150 }, (l) => (l.hoaFeeMonthly ?? 0) <= 150],
    ["max days on market", { maxDaysOnMarket: 14 }, (l) => (l.daysOnMarket ?? Infinity) <= 14],
    ["status pending", { statuses: ["pending"] }, (l) => l.status === "pending"],
  ])("%s", (_name, criteria, rule) => {
    const results = run({ ...anyStatus, ...criteria });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(rule)).toBe(true);
  });
});

describe("matchesCriteria: semantics", () => {
  test("default status is active only", () => {
    const results = run({});
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((l) => l.status === "active")).toBe(true);
  });

  test("combination of city, beds, and type", () => {
    const results = run({ city: "franklin", minBeds: 3, propertyTypes: ["single_family"], ...anyStatus });
    expect(results.length).toBeGreaterThan(0);
    expect(
      results.every((l) => l.address.city === "Franklin" && (l.beds ?? 0) >= 3 && l.propertyType === "single_family"),
    ).toBe(true);
  });

  test("impossible combination returns nothing", () => {
    expect(run({ city: "columbia", minPrice: 5_000_000 })).toEqual([]);
  });

  test("land is excluded by a beds filter", () => {
    expect(run({ minBeds: 1, ...anyStatus }).some((l) => l.propertyType === "land")).toBe(false);
  });

  test("max HOA 0 keeps listings without an HOA", () => {
    const results = run({ maxHoa: 0, ...anyStatus });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((l) => l.hoaFeeMonthly === undefined || l.hoaFeeMonthly === 0)).toBe(true);
  });

  test("price filters exclude listings without a price", () => {
    const noPrice: Listing = { ...all[0]!, price: null, status: "active" };
    expect(matchesCriteria(noPrice, { minPrice: 1 }, MARKETS)).toBe(false);
    expect(matchesCriteria(noPrice, {}, MARKETS)).toBe(true);
  });

  test("q does not match a withheld street address", () => {
    const hidden: Listing = {
      ...all[0]!,
      status: "active",
      address: { ...all[0]!.address, line1: "77 Secretpath Lane", displayAddress: false },
    };
    expect(matchesCriteria(hidden, { q: "secretpath" }, MARKETS)).toBe(false);
  });
});

describe("sortListings", () => {
  const sample = all.slice(0, 40);

  test("newest first by listing date", () => {
    const dates = sortListings(sample, "newest").map((l) => l.timestamps.listedAt!);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  test("price ascending and descending put missing prices last", () => {
    const withNull = [...sample, { ...sample[0]!, price: null, ref: { providerKey: "mock", listingId: "x" }, mlsId: "X" }];
    for (const sort of ["price_asc", "price_desc"] as const) {
      const sorted = sortListings(withNull, sort);
      expect(sorted.at(-1)!.price).toBeNull();
      const prices = sorted.slice(0, -1).map((l) => l.price!);
      const expected = [...prices].sort((a, b) => (sort === "price_asc" ? a - b : b - a));
      expect(prices).toEqual(expected);
    }
  });

  test("largest square footage first, unknown last", () => {
    const sorted = sortListings(sample, "sqft_desc");
    const known = sorted.filter((l) => l.sqft !== undefined).map((l) => l.sqft!);
    expect(known).toEqual([...known].sort((a, b) => b - a));
    const firstUnknown = sorted.findIndex((l) => l.sqft === undefined);
    if (firstUnknown !== -1) expect(sorted.slice(firstUnknown).every((l) => l.sqft === undefined)).toBe(true);
  });

  test("does not mutate its input", () => {
    const copy = [...sample];
    sortListings(sample, "price_asc");
    expect(sample).toEqual(copy);
  });
});

describe("paginate", () => {
  const items = Array.from({ length: 120 }, (_, i) => i);

  test("page 5 of 24 is full", () => {
    expect(paginate(items, 5, 24)).toEqual({ items: items.slice(96, 120), page: 5, totalPages: 5 });
  });

  test("page beyond the end is clamped to the last page", () => {
    expect(paginate(items, 6, 24).page).toBe(5);
  });

  test("empty list has zero pages", () => {
    expect(paginate([], 1, 24)).toEqual({ items: [], page: 1, totalPages: 0 });
  });
});

describe("buildFilterOptions", () => {
  test("mock supports every filter and lists all markets and types", () => {
    const options = buildFilterOptions(MARKETS);
    expect(options.cities).toHaveLength(17);
    expect(options.propertyTypes).toEqual(["single_family", "townhome", "condo", "multi_family", "land"]);
    expect(Object.values(options.supports).every(Boolean)).toBe(true);
  });
});

describe("buildFilterOptions neighborhoods", () => {
  test("lists each neighborhood once, sorted", () => {
    const n = buildFilterOptions(MARKETS, all).neighborhoods;
    expect(n.length).toBeGreaterThan(0);
    expect(n).toEqual([...new Set(n)].sort());
  });
});

describe("review fixes: location text", () => {
  test.each(["Franklin, TN", "franklin tn", "Franklin, Tennessee"])("%s matches Franklin listings", (q) => {
    const results = run({ q });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((l) => l.address.city === "Franklin")).toBe(true);
  });
});

describe("review fixes: location text keeps every letter", () => {
  test.each(["Murfreesboro", "Spring Hill", "Hendersonville, TN", "murfreesboro tennessee"])("%s finds its city", (q) => {
    const city = q.replace(/,?\s*(tn|tennessee)$/i, "").toLowerCase();
    const results = run({ q, ...anyStatus });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((l) => l.address.city.toLowerCase() === city)).toBe(true);
  });
});
