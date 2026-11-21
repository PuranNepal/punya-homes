import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { getSiteSettings, missingPublicSettings } from "@/server/settings/site-settings";

const FEATURED = [
  "Nashville",
  "Antioch",
  "Smyrna",
  "La Vergne",
  "Murfreesboro",
  "Franklin",
  "Brentwood",
  "Mount Juliet",
];

describe("markets", () => {
  test("there are 17 target markets", () => {
    expect(MARKETS).toHaveLength(17);
  });

  test("featured markets are the owner's 8, in order", () => {
    const featured = MARKETS.filter((m) => m.featured).sort(
      (a, b) => (a.featuredOrder ?? 0) - (b.featuredOrder ?? 0),
    );
    expect(featured.map((m) => m.name)).toEqual(FEATURED);
  });

  test("slugs are unique kebab-case", () => {
    const slugs = MARKETS.map((m) => m.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(slugs).toContain("la-vergne");
    expect(slugs).toContain("mount-juliet");
  });
});

describe("site settings", () => {
  test("no contact data is invented", () => {
    expect(SITE_DEFAULTS.brokeragePhone).toBeNull();
    expect(SITE_DEFAULTS.agentPhone).toBeNull();
    expect(SITE_DEFAULTS.agentEmail).toBeNull();
  });

  test("defaults identify the agent and brokerage", () => {
    expect(SITE_DEFAULTS.agentLicensedName).toBe("Punya Nepal");
    expect(SITE_DEFAULTS.agentTitle).toBe("REALTOR®");
    expect(SITE_DEFAULTS.brokerageName).toBe("Realty ONE Group Music City");
  });

  test("defaults are missing phone and IDX disclaimer for public launch", () => {
    expect(missingPublicSettings(SITE_DEFAULTS)).toEqual(["brokeragePhone", "idxDisclaimerText"]);
  });

  test("whitespace-only value counts as missing", () => {
    const s = {
      ...SITE_DEFAULTS,
      brokeragePhone: "   ",
      idxDisclaimerText: "Disclaimer",
    };
    expect(missingPublicSettings(s)).toEqual(["brokeragePhone"]);
  });

  test("getSiteSettings returns the defaults in Phase 1", async () => {
    expect(await getSiteSettings()).toEqual(SITE_DEFAULTS);
  });
});
