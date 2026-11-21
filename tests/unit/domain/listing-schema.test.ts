import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { listingSchema } from "@/domain/listing-schema";
import { generateDemoListings } from "@/server/listings/mock/generate";

const listings = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });

describe("listingSchema", () => {
  test("every generated listing parses unchanged", () => {
    for (const l of listings) expect(listingSchema.parse(l)).toEqual(l);
  });

  test("a land listing without beds parses", () => {
    const land = listings.find((l) => l.propertyType === "land")!;
    expect(listingSchema.safeParse(land).success).toBe(true);
  });

  test("a wrong price type fails", () => {
    expect(listingSchema.safeParse({ ...listings[0], price: "abc" }).success).toBe(false);
  });

  test("an empty object fails", () => {
    expect(listingSchema.safeParse({}).success).toBe(false);
  });
});
