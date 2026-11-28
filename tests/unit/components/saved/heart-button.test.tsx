import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { HeartButton } from "@/components/saved/HeartButton";
import { __resetSavedHomesForTests, SAVED_HOMES_KEY } from "@/lib/saved-homes-store";

const listingRef = { providerKey: "mock", listingId: "demo-0001" };

beforeEach(() => {
  localStorage.clear();
  __resetSavedHomesForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("HeartButton", () => {
  test("saves and unsaves on this device", async () => {
    const user = userEvent.setup();
    render(<HeartButton listingRef={listingRef} address="123 Lanternbrook Way" />);
    const button = screen.getByRole("button", { name: "Save 123 Lanternbrook Way to saved homes" });
    expect(button).toHaveAttribute("aria-pressed", "false");

    await user.click(button);
    const saved = screen.getByRole("button", { name: "Remove 123 Lanternbrook Way from saved homes" });
    expect(saved).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(localStorage.getItem(SAVED_HOMES_KEY) ?? "[]")).toEqual([listingRef]);

    await user.click(saved);
    expect(screen.getByRole("button", { name: /^Save / })).toHaveAttribute("aria-pressed", "false");
    expect(JSON.parse(localStorage.getItem(SAVED_HOMES_KEY) ?? "[]")).toEqual([]);
  });

  test("withheld address uses 'this home'", () => {
    render(<HeartButton listingRef={listingRef} address={null} />);
    expect(screen.getByRole("button", { name: "Save this home to saved homes" })).toBeInTheDocument();
  });

  test("blocked storage still toggles without throwing", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const user = userEvent.setup();
    render(<HeartButton listingRef={listingRef} address="123 Lanternbrook Way" />);
    await user.click(screen.getByRole("button", { name: /^Save / }));
    expect(screen.getByRole("button", { name: /^Remove / })).toHaveAttribute("aria-pressed", "true");
  });

  test("a change in another tab updates the button", () => {
    render(<HeartButton listingRef={listingRef} address="123 Lanternbrook Way" />);
    act(() => {
      localStorage.setItem(SAVED_HOMES_KEY, JSON.stringify([listingRef]));
      window.dispatchEvent(new StorageEvent("storage", { key: SAVED_HOMES_KEY }));
    });
    expect(screen.getByRole("button", { name: /^Remove / })).toHaveAttribute("aria-pressed", "true");
  });
});
