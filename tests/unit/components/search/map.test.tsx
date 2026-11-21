import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import { listingPath } from "@/domain/format";
import type { Listing } from "@/domain/listing";
import { parseSearchParams } from "@/domain/search-params";
import { parseEnv } from "@/server/config/env";
import { generateDemoListings } from "@/server/listings/mock/generate";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { resolveTileConfig, toMapPins } from "@/components/search/map-pins";
import { ViewToggle } from "@/components/search/ViewToggle";

const [a, b, c] = generateDemoListings({ seed: 20261121, count: 3, markets: MARKETS, referenceDate: "2026-11-01" });

describe("toMapPins", () => {
  test("skips listings without coordinates (never a 0,0 pin)", () => {
    const noGeo: Listing = { ...b!, geo: undefined };
    const pins = toMapPins([a!, noGeo, c!]);
    expect(pins.map((p) => p.id)).toEqual([a!.ref.listingId, c!.ref.listingId]);
    expect(pins.some((p) => p.lat === 0 && p.lng === 0)).toBe(false);
  });

  test("compact price labels", () => {
    const label = (price: number | null) => toMapPins([{ ...a!, price }])[0]!.label;
    expect(label(425_000)).toBe("$425K");
    expect(label(1_250_000)).toBe("$1.3M");
    expect(label(null)).toBe("N/A");
    expect(label(0)).toBe("N/A");
  });

  test("pins link to the listing and carry the demo flag", () => {
    const pin = toMapPins([a!])[0]!;
    expect(pin.href).toBe(listingPath(a!));
    expect(pin.isDemo).toBe(true);
    expect(pin.address).toContain(a!.address.city);
  });
});

describe("resolveTileConfig", () => {
  test("development defaults to OpenStreetMap tiles", () => {
    expect(resolveTileConfig(parseEnv({}))).toEqual({
      url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution: "© OpenStreetMap contributors",
    });
  });

  test("production without a configured provider hides the map", () => {
    expect(resolveTileConfig(parseEnv({ APP_MODE: "production" }))).toBeNull();
  });

  test("a configured provider is used", () => {
    const env = parseEnv({
      APP_MODE: "production",
      MAP_TILE_URL: "https://tiles.example.com/{z}/{x}/{y}.png",
      MAP_TILE_ATTRIBUTION: "© Example Maps",
    });
    expect(resolveTileConfig(env)).toEqual({
      url: "https://tiles.example.com/{z}/{x}/{y}.png",
      attribution: "© Example Maps",
    });
  });
});

describe("ViewToggle", () => {
  test("Map sets view=map and keeps filters", async () => {
    const user = userEvent.setup();
    render(<ViewToggle parsed={parseSearchParams({ city: "franklin" }, MARKETS)} />);
    expect(screen.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Map" }));
    expect(push).toHaveBeenLastCalledWith("/search?city=franklin&view=map", { scroll: false });
  });
});

describe("review fixes: coordinate sanity", () => {
  test.each([
    ["0,0", { lat: 0, lng: 0 }],
    ["NaN", { lat: Number.NaN, lng: -86.7 }],
    ["out of range", { lat: 120, lng: -86.7 }],
  ])("%s coordinates get no pin", (_name, geo) => {
    const bad: Listing = { ...a!, geo: { ...geo, precision: "exact" } };
    expect(toMapPins([bad])).toEqual([]);
  });
});
