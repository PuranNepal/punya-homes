import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, test } from "vitest";
import { SavedCount } from "@/components/saved/SavedCount";
import { __resetSavedHomesForTests, SAVED_HOMES_KEY } from "@/lib/saved-homes-store";

beforeEach(() => {
  localStorage.clear();
  __resetSavedHomesForTests();
});

describe("SavedCount", () => {
  test("links to /saved with no badge when nothing is saved", () => {
    render(<SavedCount />);
    const link = screen.getByRole("link", { name: "Saved homes" });
    expect(link).toHaveAttribute("href", "/saved");
  });

  test("shows the count when homes are saved", () => {
    localStorage.setItem(
      SAVED_HOMES_KEY,
      JSON.stringify([
        { providerKey: "mock", listingId: "demo-0001" },
        { providerKey: "mock", listingId: "demo-0002" },
      ]),
    );
    render(<SavedCount />);
    expect(screen.getByRole("link", { name: "Saved homes (2)" })).toBeInTheDocument();
  });
});
