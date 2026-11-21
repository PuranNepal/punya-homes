import { describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import { parseEnv } from "@/server/config/env";
import { createListingService } from "@/server/listings/listing-service";
import {
  DemoDataUnavailableError,
  StaticDemoListingSource,
  type DemoListingSource,
} from "@/server/listings/mock/demo-source";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { MockPropertyProvider } from "@/server/listings/mock/mock-provider";

const listings = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });

describe("StaticDemoListingSource", () => {
  test("returns the listings it was given", async () => {
    expect(await new StaticDemoListingSource(listings).loadAll()).toBe(listings);
  });
});

describe("unavailable demo data", () => {
  test("featured listings reject with DemoDataUnavailableError", async () => {
    const broken: DemoListingSource = {
      loadAll: () => Promise.reject(new DemoDataUnavailableError("down")),
    };
    const service = createListingService(new MockPropertyProvider(broken), parseEnv({}));
    await expect(service.getFeatured()).rejects.toBeInstanceOf(DemoDataUnavailableError);
  });
});

describe("missing database configuration", () => {
  test("building the mock provider does not throw, and loading reports unavailable", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { getPropertyDataProvider } = await import("@/server/listings/factory");
    const provider = getPropertyDataProvider(parseEnv({}));
    await expect(provider.getFeaturedProperties()).rejects.toBeInstanceOf(DemoDataUnavailableError);
    vi.unstubAllEnvs();
  });
});
