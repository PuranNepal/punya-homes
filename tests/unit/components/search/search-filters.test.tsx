import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { MARKETS } from "@/config/markets";
import type { FilterOptions } from "@/domain/search";
import { parseSearchParams } from "@/domain/search-params";
import { buildFilterOptions } from "@/server/listings/mock/search";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
const countSearchResults = vi.fn<(query: string) => Promise<number>>(async () => 7);
vi.mock("@/app/search/actions", () => ({ countSearchResults: (q: string) => countSearchResults(q) }));

import { FilterSheet } from "@/components/search/FilterSheet";
import { SearchFilters } from "@/components/search/SearchFilters";

const options = buildFilterOptions(MARKETS);
const parsed = (raw: Record<string, string> = {}) => parseSearchParams(raw, MARKETS);
const renderFilters = (raw: Record<string, string> = {}, opts: FilterOptions = options) =>
  render(<SearchFilters parsed={parsed(raw)} options={opts} locationSuggestions={["Franklin", "37064"]} />);

beforeEach(() => {
  replace.mockClear();
  countSearchResults.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("SearchFilters (live)", () => {
  test("choosing beds updates the URL", async () => {
    const user = userEvent.setup();
    renderFilters();
    await user.selectOptions(screen.getByLabelText("Bedrooms"), "3");
    expect(replace).toHaveBeenLastCalledWith("/search?beds=3", { scroll: false });
  });

  test("changing a filter keeps others and resets the page", async () => {
    const user = userEvent.setup();
    renderFilters({ city: "franklin", page: "3" });
    await user.selectOptions(screen.getByLabelText("Bathrooms"), "2");
    expect(replace).toHaveBeenLastCalledWith("/search?city=franklin&baths=2", { scroll: false });
  });

  test("typing a location is debounced", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderFilters();
    await user.type(screen.getByRole("combobox", { name: "Location" }), "Frank");
    expect(replace).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenLastCalledWith("/search?q=Frank", { scroll: false });
  });

  test("unsupported filters are not shown", () => {
    renderFilters({}, { ...options, supports: { ...options.supports, daysOnMarket: false, hoa: false } });
    expect(screen.queryByLabelText("Days on market (max)")).toBeNull();
    expect(screen.queryByLabelText("HOA fee (max / month)")).toBeNull();
    expect(screen.getByLabelText("Garage")).toBeInTheDocument();
  });

  test("property types use spec order regardless of click order", async () => {
    const user = userEvent.setup();
    renderFilters();
    await user.click(screen.getByRole("checkbox", { name: "Condominium" }));
    await user.click(screen.getByRole("checkbox", { name: "Single-family" }));
    expect(replace).toHaveBeenLastCalledWith("/search?types=single_family,condo", { scroll: false });
  });

  test("Land appears only when the provider supports it", () => {
    renderFilters({}, { ...options, propertyTypes: ["single_family", "condo"] });
    expect(screen.queryByRole("checkbox", { name: "Land" })).toBeNull();
  });

  test("clear all returns to an unfiltered search", async () => {
    const user = userEvent.setup();
    renderFilters({ beds: "3", city: "franklin" });
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(replace).toHaveBeenLastCalledWith("/search", { scroll: false });
  });

  test("a selected city shows as a removable tag", async () => {
    const user = userEvent.setup();
    renderFilters({ city: "mount-juliet", beds: "2" });
    await user.click(screen.getByRole("button", { name: "Remove city: Mount Juliet" }));
    expect(replace).toHaveBeenLastCalledWith("/search?beds=2", { scroll: false });
  });

  test("controls reflect the URL", () => {
    renderFilters({ beds: "4", types: "condo", newConstruction: "1" });
    expect(screen.getByLabelText("Bedrooms")).toHaveValue("4");
    expect(screen.getByRole("checkbox", { name: "Condominium" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "New construction" })).toBeChecked();
  });
});

describe("FilterSheet (mobile, staged)", () => {
  test("changes are staged, counted, then applied on Show", async () => {
    const user = userEvent.setup();
    render(<FilterSheet parsed={parsed()} options={options} locationSuggestions={[]} total={120} />);
    await user.click(screen.getByRole("button", { name: /^Filters/ }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    await user.selectOptions(within(dialog).getByLabelText("Bedrooms"), "3");
    expect(replace).not.toHaveBeenCalled();
    expect(countSearchResults).toHaveBeenLastCalledWith("beds=3");
    const show = await within(dialog).findByRole("button", { name: "Show 7 homes" });
    await user.click(show);
    expect(replace).toHaveBeenLastCalledWith("/search?beds=3", { scroll: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("Escape closes without applying", async () => {
    const user = userEvent.setup();
    render(<FilterSheet parsed={parsed()} options={options} locationSuggestions={[]} total={120} />);
    await user.click(screen.getByRole("button", { name: /^Filters/ }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  test("the Filters button shows how many filters are active", () => {
    render(<FilterSheet parsed={parsed({ beds: "3", city: "franklin" })} options={options} locationSuggestions={[]} total={4} />);
    expect(screen.getByRole("button", { name: "Filters (2 active)" })).toBeInTheDocument();
  });
});
