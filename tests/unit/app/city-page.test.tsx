import { render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));
vi.mock("@/server/listings/listing-service", () => ({
  getListingService: () => ({ search: async () => ({ listings: [], total: 0, page: 1, pageSize: 12 }) }),
}));

import { Footer } from "@/components/layout/Footer";
import CityPage, { generateMetadata } from "@/app/homes-for-sale/[city]/page";

const props = (city: string) => ({ params: Promise.resolve({ city }) }) as PageProps<"/homes-for-sale/[city]">;

describe("city landing page", () => {
  test("metadata title", async () => {
    expect((await generateMetadata(props("franklin"))).title).toBe("Homes for Sale in Franklin, TN | Punya Homes");
  });

  test("unknown city is a 404", async () => {
    await expect(CityPage(props("atlantis"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  test("renders the heading and a link to the full search", async () => {
    render(await CityPage(props("brentwood")));
    expect(screen.getByRole("heading", { level: 1, name: "Homes for Sale in Brentwood, TN" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See all Brentwood homes" })).toHaveAttribute(
      "href",
      "/search?city=brentwood",
    );
  });
});

describe("footer service areas", () => {
  test("links to all 17 city pages", () => {
    render(<Footer settings={SITE_DEFAULTS} showPlaceholders={false} showIdxDisclaimer={false} />);
    const nav = screen.getByRole("navigation", { name: "Service areas" });
    const links = nav.querySelectorAll("a");
    expect(links).toHaveLength(17);
    expect([...links].map((a) => a.getAttribute("href"))).toContain("/homes-for-sale/mount-juliet");
  });
});
