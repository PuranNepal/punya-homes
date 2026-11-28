import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { parseSearchParams } from "@/domain/search-params";
import { describeSearch } from "@/domain/search-summary";

const summary = (raw: Record<string, string>) => describeSearch(parseSearchParams(raw, MARKETS).criteria, MARKETS);

describe("describeSearch", () => {
  test("no filters", () => {
    expect(summary({})).toBe("All homes");
  });

  test("city, beds, and a maximum price", () => {
    expect(summary({ city: "franklin", beds: "3", maxPrice: "600000" })).toBe("Franklin · up to $600k · 3+ beds");
  });

  test("text location, price range, baths, one property type", () => {
    expect(summary({ q: "37064", minPrice: "300000", maxPrice: "1250000", baths: "2", types: "condo" })).toBe(
      "37064 · $300k–$1.25M · 2+ baths · Condominium",
    );
  });

  test("a minimum price and several types", () => {
    expect(summary({ minPrice: "400000", types: "condo,townhome" })).toBe("from $400k · 2 home types");
  });

  test("never longer than 80 characters", () => {
    expect(summary({ q: "x".repeat(100) }).length).toBeLessThanOrEqual(80);
  });
});
