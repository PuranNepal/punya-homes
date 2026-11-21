import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { hasActiveFilters, parseSearchParams, toQueryString, type RawParams } from "@/domain/search-params";

const qs = (raw: RawParams) => toQueryString(parseSearchParams(raw, MARKETS));
const roundTrip = (raw: RawParams) =>
  toQueryString(parseSearchParams(Object.fromEntries(new URLSearchParams(qs(raw))), MARKETS));

describe("parseSearchParams", () => {
  test("empty params are the defaults", () => {
    expect(parseSearchParams({}, MARKETS)).toEqual({
      criteria: { sort: "newest", page: 1 },
      view: "list",
    });
    expect(qs({})).toBe("");
  });

  test("blank values and unknown cities are dropped", () => {
    expect(qs({ q: "", beds: "", city: "atlantis" })).toBe("");
  });

  test("invalid numbers and out-of-range beds/baths are dropped", () => {
    expect(qs({ beds: "abc", baths: "9" })).toBe("");
    expect(qs({ beds: "2.5", minPrice: "-5" })).toBe("");
  });

  test("reversed price range is swapped", () => {
    expect(qs({ minPrice: "900000", maxPrice: "100000" })).toBe("minPrice=100000&maxPrice=900000");
  });

  test("reversed sqft and year ranges are swapped", () => {
    expect(qs({ minSqft: "3000", maxSqft: "1000", minYear: "2020", maxYear: "1990" })).toBe(
      "minSqft=1000&maxSqft=3000&minYear=1990&maxYear=2020",
    );
  });

  test("types keep known values, deduplicated, in spec order", () => {
    expect(qs({ types: "land,condo,bogus,condo" })).toBe("types=condo,land");
  });

  test("status keeps known values in spec order", () => {
    expect(qs({ status: "closed,active,nope" })).toBe("status=active,closed");
  });

  test("known city, sort, page, and view are kept in canonical order", () => {
    expect(qs({ view: "map", page: "2", sort: "price_asc", city: "la-vergne" })).toBe(
      "city=la-vergne&sort=price_asc&page=2&view=map",
    );
  });

  test("defaults are omitted", () => {
    expect(qs({ sort: "newest", page: "1", view: "list" })).toBe("");
  });

  test("invalid sort, page, and view fall back to defaults", () => {
    expect(qs({ sort: "cheapest", page: "0", view: "grid" })).toBe("");
  });

  test("newConstruction is only true for 1", () => {
    expect(qs({ newConstruction: "1" })).toBe("newConstruction=1");
    expect(qs({ newConstruction: "yes" })).toBe("");
  });

  test("criteria fields are mapped", () => {
    const { criteria } = parseSearchParams(
      { beds: "3", baths: "2", minLot: "1", garage: "2", maxDom: "30", maxHoa: "200" },
      MARKETS,
    );
    expect(criteria).toMatchObject({
      minBeds: 3,
      minBaths: 2,
      minLotAcres: 1,
      minGarage: 2,
      maxDaysOnMarket: 30,
      maxHoa: 200,
    });
  });

  test("array values use the first item", () => {
    expect(qs({ beds: ["2", "4"] })).toBe("beds=2");
  });

  test("q is trimmed and limited to 100 characters", () => {
    const { criteria } = parseSearchParams({ q: `  ${"a".repeat(300)}  ` }, MARKETS);
    expect(criteria.q).toHaveLength(100);
  });

  test("q is URL-encoded in the query string", () => {
    expect(qs({ q: "Mount Juliet" })).toBe("q=Mount+Juliet");
  });

  test.each<RawParams>([
    {},
    { minPrice: "900000", maxPrice: "100000", types: "land,condo" },
    { q: "Mount Juliet", city: "franklin", status: "pending,active", view: "map", page: "3" },
  ])("round trip is stable: %o", (raw) => {
    expect(roundTrip(raw)).toBe(qs(raw));
  });
});

describe("hasActiveFilters", () => {
  test("sort, page, and view alone are not filters", () => {
    expect(hasActiveFilters(parseSearchParams({ sort: "price_asc", page: "2", view: "map" }, MARKETS).criteria)).toBe(false);
  });

  test("any filter counts", () => {
    expect(hasActiveFilters(parseSearchParams({ beds: "2" }, MARKETS).criteria)).toBe(true);
  });
});

describe("review fixes: q handling", () => {
  test("cutting q never splits an emoji (no URIError)", () => {
    const raw = { q: `${"a".repeat(99)}😀😀` };
    expect(() => toQueryString(parseSearchParams(raw, MARKETS))).not.toThrow();
    expect(parseSearchParams(raw, MARKETS).criteria.q).toBe(`${"a".repeat(99)}😀`);
  });

  test("q is trimmed again after cutting", () => {
    const raw = { q: `${"a".repeat(99)} b` };
    expect(parseSearchParams(raw, MARKETS).criteria.q).toBe("a".repeat(99));
  });
});
