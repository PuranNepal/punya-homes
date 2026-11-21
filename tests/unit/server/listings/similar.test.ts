import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import type { Listing } from "@/domain/listing";
import { parseEnv } from "@/server/config/env";
import { createListingService } from "@/server/listings/listing-service";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { StaticDemoListingSource } from "@/server/listings/mock/demo-source";
import { MockPropertyProvider } from "@/server/listings/mock/mock-provider";

const listings = generateDemoListings({
  seed: 20261121,
  count: 120,
  markets: MARKETS,
  referenceDate: "2026-11-01",
});
const service = createListingService(new MockPropertyProvider(new StaticDemoListingSource(listings)), parseEnv({}));

const active = listings.filter((l) => l.status === "active");
const othersInCity = (l: Listing) =>
  active.filter((o) => o.address.city === l.address.city && o.ref.listingId !== l.ref.listingId);
const countyOf = (l: Listing) => MARKETS.find((m) => m.name === l.address.city)!.county;

// Priced listing in the busiest city, so same-city results exist.
const busiestCity = [...new Set(active.map((l) => l.address.city))].sort(
  (a, b) => active.filter((l) => l.address.city === b).length - active.filter((l) => l.address.city === a).length,
)[0]!;
const subject = active.find((l) => l.address.city === busiestCity && l.price !== null)!;

describe("ListingService.getSimilar", () => {
  test("never includes the listing itself and has no duplicates", async () => {
    const similar = await service.getSimilar(subject);
    expect(similar.some((l) => l.ref.listingId === subject.ref.listingId)).toBe(false);
    expect(new Set(similar.map((l) => l.ref.listingId)).size).toBe(similar.length);
  });

  test("returns at most 6 by default and honours the limit", async () => {
    expect((await service.getSimilar(subject)).length).toBeLessThanOrEqual(6);
    expect((await service.getSimilar(subject, 2)).length).toBeLessThanOrEqual(2);
  });

  test("the first results share the city", async () => {
    const similar = await service.getSimilar(subject);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar[0]!.address.city).toBe(subject.address.city);
  });

  test("same-city results are within +/-20% price", async () => {
    const similar = await service.getSimilar(subject);
    const price = subject.price!;
    const sameType = similar.filter((l) => l.address.city === subject.address.city && l.propertyType === subject.propertyType);
    for (const l of sameType) {
      expect(l.price).toBeGreaterThanOrEqual(price * 0.8);
      expect(l.price).toBeLessThanOrEqual(price * 1.2);
    }
  });

  test("a listing in a market with no similar homes still gets results from the same county", async () => {
    // Derive a lone listing: strip its city so no other listing shares it, keep a real county sibling market.
    const candidate = active.find(
      (l) =>
        othersInCity(l).length === 0 &&
        MARKETS.some((m) => m.county === countyOf(l) && m.name !== l.address.city && active.some((o) => o.address.city === m.name)),
    );
    const lone = candidate ?? {
      ...subject,
      ref: { ...subject.ref, listingId: "lone-listing" },
      address: { ...subject.address, city: MARKETS.find((m) => m.county === countyOf(subject) && m.name !== subject.address.city)!.name },
      price: null,
    };
    // Make the county fallback unambiguous: nothing else in the lone listing's own city.
    const own = lone.address.city;
    const isolated = createListingService(
      new MockPropertyProvider(
        new StaticDemoListingSource(listings.filter((l) => l.address.city !== own || l.ref.listingId === lone.ref.listingId)),
      ),
      parseEnv({}),
    );
    const similar = await isolated.getSimilar({ ...lone, price: null });
    expect(similar.length).toBeGreaterThan(0);
    for (const l of similar) {
      expect(l.address.city).not.toBe(own);
      expect(countyOf(l)).toBe(countyOf(lone));
    }
  });

  test("a null-price listing still returns same-city results", async () => {
    const nullPrice: Listing = { ...subject, price: null };
    const similar = await service.getSimilar(nullPrice);
    expect(similar.length).toBeGreaterThan(0);
    expect(similar[0]!.address.city).toBe(subject.address.city);
    expect(similar.some((l) => l.ref.listingId === subject.ref.listingId)).toBe(false);
  });
});
