import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { PROPERTY_TYPES } from "@/domain/listing";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { renderDemoIllustration } from "@/server/listings/mock/illustration";

const OPTS = { seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" };
const listings = generateDemoListings(OPTS);

describe("generateDemoListings", () => {
  test("generates the requested count", () => {
    expect(listings).toHaveLength(120);
  });

  test("is deterministic for the same seed", () => {
    expect(generateDemoListings(OPTS)).toEqual(listings);
  });

  test("about 70% are in featured markets", () => {
    const featured = new Set(MARKETS.filter((m) => m.featured).map((m) => m.name));
    const share = listings.filter((l) => featured.has(l.address.city)).length / listings.length;
    expect(share).toBeGreaterThanOrEqual(0.65);
    expect(share).toBeLessThanOrEqual(0.75);
  });

  test("every market has at least 3 listings", () => {
    for (const m of MARKETS) {
      expect(listings.filter((l) => l.address.city === m.name).length, m.name).toBeGreaterThanOrEqual(3);
    }
  });

  test("all property types are present", () => {
    expect(new Set(listings.map((l) => l.propertyType))).toEqual(new Set(PROPERTY_TYPES));
  });

  test("land has no beds, baths, sqft, or garage", () => {
    for (const l of listings.filter((x) => x.propertyType === "land")) {
      expect(l.beds).toBeUndefined();
      expect(l.bathsFull).toBeUndefined();
      expect(l.sqft).toBeUndefined();
      expect(l.garageSpaces).toBeUndefined();
      expect(l.lotSizeAcres).toBeGreaterThanOrEqual(0.5);
    }
  });

  test("every listing is labeled demo with a DEMO MLS id", () => {
    const ids = listings.map((l) => l.mlsId);
    expect(new Set(ids).size).toBe(120);
    for (const l of listings) {
      expect(l.isDemo).toBe(true);
      expect(l.mlsId).toMatch(/^DEMO-\d{4}$/);
      expect(l.ref).toEqual({ providerKey: "mock", listingId: l.mlsId!.toLowerCase() });
      expect(l.attribution.sourceName).toBe("Demo listing — fictional, not an MLS record.");
    }
  });

  test("no fabricated school data", () => {
    expect(listings.every((l) => l.schools === undefined)).toBe(true);
  });

  test("listing dates never pass the reference date", () => {
    for (const l of listings) expect(l.timestamps.listedAt! <= "2026-11-01").toBe(true);
  });

  test("ZIP codes belong to the listing's market", () => {
    for (const l of listings) {
      const market = MARKETS.find((m) => m.name === l.address.city)!;
      expect(market.zipCodes).toContain(l.address.postalCode);
    }
  });

  test("media are labeled illustrations", () => {
    for (const l of listings) {
      expect(l.media.length).toBeGreaterThanOrEqual(4);
      expect(l.media.length).toBeLessThanOrEqual(8);
      expect(l.media[0]!.url).toBe(`/demo-images/${l.ref.listingId}-1.svg`);
      expect(l.media.every((m) => m.kind === "illustration")).toBe(true);
    }
  });

  test("status mix includes every demo status", () => {
    expect(new Set(listings.map((l) => l.status))).toEqual(
      new Set(["active", "pending", "under_contract", "closed"]),
    );
  });
});

describe("renderDemoIllustration", () => {
  test("produces a labeled SVG deterministically", () => {
    const a = renderDemoIllustration({ seed: 7, propertyType: "condo", label: "DEMO-0001" });
    expect(a.startsWith("<svg")).toBe(true);
    expect(a).toContain("Illustration");
    expect(renderDemoIllustration({ seed: 7, propertyType: "condo", label: "DEMO-0001" })).toBe(a);
  });

  test("escapes the label", () => {
    const svg = renderDemoIllustration({ seed: 1, propertyType: "land", label: "<x>&" });
    expect(svg).not.toContain("<x>");
    expect(svg).toContain("&lt;x&gt;&amp;");
  });
});
