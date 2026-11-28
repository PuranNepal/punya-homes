import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import { parseEnv } from "@/server/config/env";
import { createListingService, type ListingService } from "@/server/listings/listing-service";
import { StaticDemoListingSource } from "@/server/listings/mock/demo-source";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { MockPropertyProvider } from "@/server/listings/mock/mock-provider";

const listings = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
let service: ListingService;
vi.mock("@/server/listings/listing-service", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/listings/listing-service")>();
  return { ...actual, getListingService: () => service };
});

import { getSavedListings } from "@/app/saved/actions";

const ref = (listingId: string) => ({ providerKey: "mock", listingId });

beforeEach(() => {
  service = createListingService(new MockPropertyProvider(new StaticDemoListingSource(listings)), parseEnv({}));
});
afterEach(() => vi.restoreAllMocks());

describe("getSavedListings", () => {
  test.each([["not an array", "x"], ["101 items", Array.from({ length: 101 }, (_, i) => ref(`demo-${i}`))], ["missing fields", [{ listingId: "demo-0001" }]]])(
    "invalid input (%s) gives []",
    async (_name, input) => {
      expect(await getSavedListings(input)).toEqual([]);
    },
  );

  test("known ids resolve and unknown ids are unavailable, in order", async () => {
    const result = await getSavedListings([ref("demo-0002"), ref("demo-9999")]);
    expect(result.map((r) => r.ref.listingId)).toEqual(["demo-0002", "demo-9999"]);
    expect(result[0]!.listing?.ref.listingId).toBe("demo-0002");
    expect(result[1]!.listing).toBeNull();
  });

  test("a lookup failure for one home only marks that home unavailable", async () => {
    const real = service.getById.bind(service);
    service = { ...service, getById: async (id) => (id === "demo-0003" ? Promise.reject(new Error("down")) : real(id)) };
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await getSavedListings([ref("demo-0003"), ref("demo-0004")]);
    expect(result[0]!.listing).toBeNull();
    expect(result[1]!.listing).not.toBeNull();
  });

  test("production never returns demo listings", async () => {
    service = createListingService(
      new MockPropertyProvider(new StaticDemoListingSource(listings)),
      parseEnv({ APP_MODE: "production" }),
    );
    const result = await getSavedListings([ref("demo-0001")]);
    expect(result[0]!.listing).toBeNull();
  });
});
