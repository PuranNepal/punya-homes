import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { buildSearchHref, QuickSearchForm } from "@/components/home/QuickSearchForm";

describe("buildSearchHref", () => {
  test("no values gives bare /search", () => {
    expect(buildSearchHref({})).toBe("/search");
  });

  test("blank values are dropped", () => {
    expect(buildSearchHref({ location: "  ", beds: "" })).toBe("/search");
  });

  test("location maps to q, values are trimmed", () => {
    expect(buildSearchHref({ location: " Franklin ", beds: "3" })).toBe("/search?q=Franklin&beds=3");
  });

  test("all fields in a stable order", () => {
    expect(
      buildSearchHref({ location: "37064", minPrice: "300000", maxPrice: "500000", beds: "2", baths: "2" }),
    ).toBe("/search?q=37064&minPrice=300000&maxPrice=500000&beds=2&baths=2");
  });
});

describe("QuickSearchForm", () => {
  test("submitting navigates to the built search URL", async () => {
    const user = userEvent.setup();
    render(<QuickSearchForm />);
    await user.type(screen.getByLabelText("Location"), "Franklin");
    await user.selectOptions(screen.getByLabelText("Bedrooms"), "3");
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(push).toHaveBeenCalledWith("/search?q=Franklin&beds=3");
  });
});
