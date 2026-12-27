import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import { listingPath, listingSlug } from "@/domain/format";
import { generateDemoListings } from "@/server/listings/mock/generate";

const all = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
const house = all.find((l) => l.propertyType === "single_family" && l.address.displayAddress)!;

const getSimilar = vi.fn(async (): Promise<unknown[]> => []);
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("@/server/settings/settings-store", async () => ({
  getSiteSettings: async () => (await import("@/config/site-defaults")).SITE_DEFAULTS,
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => redirect(path),
  notFound: () => notFound(),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/homes/x/y",
}));
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: vi.fn() }));
vi.mock("@/server/security/form-token", () => ({ getSigningSecret: () => "s", issueFormToken: () => "tok" }));
vi.mock("@/server/config/env", () => ({ getEnv: () => ({ APP_MODE: "development" }) }));
vi.mock("@/server/listings/listing-service", () => ({
  getListingService: () => ({
    getById: async (id: string) => all.find((l) => l.ref.listingId === id) ?? null,
    getSimilar: () => getSimilar(),
  }),
}));

import IdPage from "@/app/homes/[id]/page";
import SlugPage, { generateMetadata } from "@/app/homes/[id]/[slug]/page";
import ListingNotFound from "@/app/homes/[id]/[slug]/not-found";

const idProps = (id: string) => ({ params: Promise.resolve({ id }) }) as PageProps<"/homes/[id]">;
const slugProps = (id: string, slug: string) =>
  ({ params: Promise.resolve({ id, slug }), searchParams: Promise.resolve({}) }) as PageProps<"/homes/[id]/[slug]">;

beforeEach(() => {
  getSimilar.mockReset();
  getSimilar.mockResolvedValue([]);
  redirect.mockClear();
  notFound.mockClear();
});

describe("/homes/[id]", () => {
  test("redirects to the canonical path", async () => {
    await expect(IdPage(idProps(house.ref.listingId))).rejects.toThrow(`NEXT_REDIRECT:${listingPath(house)}`);
  });

  test("unknown id is a 404", async () => {
    await expect(IdPage(idProps("nope"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("/homes/[id]/[slug]", () => {
  test("a wrong slug redirects to the canonical path", async () => {
    await expect(SlugPage(slugProps(house.ref.listingId, "wrong-slug"))).rejects.toThrow(
      `NEXT_REDIRECT:${listingPath(house)}`,
    );
    expect(redirect).toHaveBeenCalledWith(listingPath(house));
  });

  test("an unknown id calls notFound", async () => {
    await expect(SlugPage(slugProps("nope", "whatever"))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });

  test("the canonical slug renders the street address as the h1, with a DEMO badge", async () => {
    render(await SlugPage(slugProps(house.ref.listingId, listingSlug(house))));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(house.address.line1);
    expect(screen.getByText("DEMO")).toBeInTheDocument();
  });

  test("similar homes render when available", async () => {
    getSimilar.mockResolvedValue(all.filter((l) => l.ref.listingId !== house.ref.listingId).slice(0, 2));
    render(await SlugPage(slugProps(house.ref.listingId, listingSlug(house))));
    expect(screen.getByRole("heading", { name: "Similar homes" })).toBeInTheDocument();
  });

  test("a similar-homes failure still renders the page, without the section, and logs the error name only", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    getSimilar.mockRejectedValue(new TypeError("provider down for buyer@example.com"));
    render(await SlugPage(slugProps(house.ref.listingId, listingSlug(house))));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(house.address.line1);
    expect(screen.queryByRole("heading", { name: "Similar homes" })).toBeNull();
    expect(error).toHaveBeenCalledWith("Similar homes failed", "TypeError");
    error.mockRestore();
  });

  test("metadata title", async () => {
    const meta = await generateMetadata(slugProps(house.ref.listingId, listingSlug(house)));
    expect(meta.title).toBe(`${house.address.line1}, ${house.address.city}, TN | Punya Homes`);
  });

  test("not-found page offers a search link", () => {
    render(<ListingNotFound />);
    expect(screen.getByText("This home is no longer available.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search homes" })).toHaveAttribute("href", "/search");
  });
});
