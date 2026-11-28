import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { __resetSavedHomesForTests, SAVED_HOMES_KEY } from "@/lib/saved-homes-store";

const listings = generateDemoListings({ seed: 20261121, count: 3, markets: MARKETS, referenceDate: "2026-11-01" });
const getSavedListings = vi.fn();
vi.mock("@/app/saved/actions", () => ({ getSavedListings: (refs: unknown) => getSavedListings(refs) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/app/inquiry/actions", () => ({ submitInquiry: vi.fn() }));

import { SavedHomesView } from "@/components/saved/SavedHomesView";

const ref = (listingId: string) => ({ providerKey: "mock", listingId });

beforeEach(() => {
  localStorage.clear();
  __resetSavedHomesForTests();
  getSavedListings.mockReset();
});

describe("SavedHomesView", () => {
  test("empty state", async () => {
    getSavedListings.mockResolvedValue([]);
    render(<SavedHomesView sendForm={null} />);
    expect(await screen.findByText("You haven't saved any homes yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Search homes" })).toHaveAttribute("href", "/search");
    expect(screen.getByText("Saved homes are kept on this device only.")).toBeInTheDocument();
  });

  test("shows available homes and marks missing ones", async () => {
    localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify([ref("demo-0001"), ref("demo-9999")]));
    getSavedListings.mockResolvedValue([
      { ref: ref("demo-0001"), listing: listings[0] },
      { ref: ref("demo-9999"), listing: null },
    ]);
    render(<SavedHomesView sendForm={null} />);
    expect(await screen.findByText("This home is no longer available.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /View Details/ })).toHaveLength(1);
  });

  test("Remove deletes a missing home from this device", async () => {
    const user = userEvent.setup();
    localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify([ref("demo-9999")]));
    getSavedListings.mockResolvedValue([{ ref: ref("demo-9999"), listing: null }]);
    render(<SavedHomesView sendForm={null} />);
    const missing = (await screen.findByText("This home is no longer available.")).closest("li")!;
    await user.click(within(missing).getByRole("button", { name: "Remove" }));
    expect(JSON.parse(localStorage.getItem(SAVED_HOMES_KEY) ?? "[]")).toEqual([]);
  });
});

describe("Send these to Punya", () => {
  const sendForm = { initialToken: "t1", settings: { agentLicensedName: "Punya Nepal", brokerageName: "Realty ONE Group Music City" } } as never;

  test("offers the form with only the available homes", async () => {
    localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify([ref("demo-0001"), ref("demo-9999")]));
    getSavedListings.mockResolvedValue([
      { ref: ref("demo-0001"), listing: listings[0] },
      { ref: ref("demo-9999"), listing: null },
    ]);
    const { container } = render(<SavedHomesView sendForm={sendForm} />);
    expect(await screen.findByRole("heading", { name: "Send these to Punya" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to Punya" })).toBeInTheDocument();
    const hidden = container.querySelector<HTMLInputElement>("input[name=savedListingIds]");
    expect(hidden?.value).toBe(listings[0]!.ref.listingId);
  });

  test("no form when nothing is available", async () => {
    localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify([ref("demo-9999")]));
    getSavedListings.mockResolvedValue([{ ref: ref("demo-9999"), listing: null }]);
    render(<SavedHomesView sendForm={sendForm} />);
    await screen.findByText("This home is no longer available.");
    expect(screen.queryByRole("heading", { name: "Send these to Punya" })).toBeNull();
  });
});
