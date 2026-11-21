import { describe, expect, test } from "vitest";
import type { PropertyDataProvider } from "@/server/listings/provider";

/** Behaviour every PropertyDataProvider must have (mock now; the authorized IDX adapter later). */
export function runProviderContract(name: string, make: () => PropertyDataProvider): void {
  describe(`PropertyDataProvider contract: ${name}`, () => {
    test("search returns at most a page and a consistent total", async () => {
      const result = await make().searchProperties({ pageSize: 24 });
      expect(result.listings.length).toBeLessThanOrEqual(24);
      expect(result.total).toBeGreaterThanOrEqual(result.listings.length);
    });

    test("every listing carries attribution", async () => {
      const { listings } = await make().searchProperties({});
      expect(listings.length).toBeGreaterThan(0);
      for (const l of listings) expect(l.attribution.sourceName.length).toBeGreaterThan(0);
    });

    test("getPropertyById round-trips a search result", async () => {
      const provider = make();
      const first = (await provider.searchProperties({})).listings[0]!;
      expect((await provider.getPropertyById(first.ref.listingId))?.ref).toEqual(first.ref);
    });

    test("unknown ids return null and status unknown", async () => {
      const provider = make();
      expect(await provider.getPropertyById("does-not-exist")).toBeNull();
      expect(await provider.getListingStatus("does-not-exist")).toBe("unknown");
    });

    test("price_asc is non-decreasing", async () => {
      const prices = (await make().searchProperties({ sort: "price_asc" })).listings
        .map((l) => l.price)
        .filter((p): p is number => p !== null);
      for (let i = 1; i < prices.length; i++) expect(prices[i]!).toBeGreaterThanOrEqual(prices[i - 1]!);
    });

    test("page 2 does not overlap page 1", async () => {
      const provider = make();
      const p1 = await provider.searchProperties({ page: 1, pageSize: 10 });
      const p2 = await provider.searchProperties({ page: 2, pageSize: 10 });
      const ids = new Set(p1.listings.map((l) => l.ref.listingId));
      expect(p2.listings.some((l) => ids.has(l.ref.listingId))).toBe(false);
    });

    test("filter options list property types", async () => {
      expect((await make().getAvailableFilters()).propertyTypes.length).toBeGreaterThan(0);
    });
  });
}
