import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { PopularLocations } from "@/components/home/PopularLocations";
import { MARKETS } from "@/config/markets";

describe("PopularLocations", () => {
  test("renders the 8 featured markets in order, linking to search", () => {
    render(<PopularLocations markets={MARKETS} />);
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual([
      "/search?city=nashville",
      "/search?city=antioch",
      "/search?city=smyrna",
      "/search?city=la-vergne",
      "/search?city=murfreesboro",
      "/search?city=franklin",
      "/search?city=brentwood",
      "/search?city=mount-juliet",
    ]);
  });
});
