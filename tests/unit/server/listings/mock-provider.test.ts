import { describe, expect, test } from "vitest";
import { featuredMarkets, MARKETS } from "@/config/markets";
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
const provider = new MockPropertyProvider(new StaticDemoListingSource(listings));

describe("MockPropertyProvider", () => {
  test("featured: one active listing per featured market, in order", async () => {
    const featured = await provider.getFeaturedProperties();
    expect(featured.map((l) => l.address.city)).toEqual(
      featuredMarkets().slice(0, 6).map((m) => m.name),
    );
    expect(featured.every((l) => l.status === "active")).toBe(true);
  });

  test("featured respects limit", async () => {
    expect(await provider.getFeaturedProperties({ limit: 3 })).toHaveLength(3);
  });

  test("getPropertyById finds a known id and returns null for unknown", async () => {
    expect(await provider.getPropertyById("demo-0001")).not.toBeNull();
    expect(await provider.getPropertyById("nope")).toBeNull();
  });

  test("images and status lookups", async () => {
    expect((await provider.getPropertyImages("demo-0001")).length).toBeGreaterThan(0);
    expect(await provider.getListingStatus("nope")).toBe("unknown");
  });

});

describe("listing service", () => {
  test("development returns demo listings", async () => {
    const service = createListingService(provider, parseEnv({}));
    expect(await service.getFeatured()).toHaveLength(6);
    expect(await service.getById("demo-0001")).not.toBeNull();
  });

  test("production never returns demo listings", async () => {
    const service = createListingService(provider, parseEnv({ APP_MODE: "production" }));
    expect(await service.getFeatured()).toEqual([]);
    expect(await service.getById("demo-0001")).toBeNull();
  });
});

describe("listing service search", () => {
  test("development search returns demo listings with a total", async () => {
    const service = createListingService(provider, parseEnv({}));
    const result = await service.search({ city: "franklin" });
    expect(result.total).toBeGreaterThan(0);
    expect(result.listings.every((l) => l.address.city === "Franklin")).toBe(true);
  });

  test("production search never returns demo listings", async () => {
    const service = createListingService(provider, parseEnv({ APP_MODE: "production" }));
    expect(await service.search({})).toMatchObject({ listings: [], total: 0 });
  });

  test("available filters come from the provider", async () => {
    const service = createListingService(provider, parseEnv({}));
    expect((await service.getAvailableFilters()).cities).toHaveLength(17);
  });
});
