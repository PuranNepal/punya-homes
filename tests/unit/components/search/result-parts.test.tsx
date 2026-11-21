import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { EmptyResults } from "@/components/search/EmptyResults";
import { Pagination } from "@/components/search/Pagination";
import { ResultsHeader } from "@/components/search/ResultsHeader";

const href = (n: number) => (n === 1 ? "/search" : `/search?page=${n}`);

describe("Pagination", () => {
  test("first page has no Previous link and marks page 1 current", () => {
    render(<Pagination page={1} totalPages={5} hrefForPage={href} />);
    expect(screen.queryByRole("link", { name: /Previous/ })).toBeNull();
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Next/ })).toHaveAttribute("href", "/search?page=2");
  });

  test("last page has no Next link", () => {
    render(<Pagination page={5} totalPages={5} hrefForPage={href} />);
    expect(screen.queryByRole("link", { name: /Next/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Previous/ })).toHaveAttribute("href", "/search?page=4");
  });

  test("shows at most 5 numbered pages", () => {
    render(<Pagination page={6} totalPages={12} hrefForPage={href} />);
    const numbers = screen.getAllByRole("link").filter((a) => /^\d+$/.test(a.textContent ?? ""));
    expect(numbers.map((a) => a.textContent)).toEqual(["4", "5", "6", "7", "8"]);
  });

  test("renders nothing for a single page", () => {
    const { container } = render(<Pagination page={1} totalPages={1} hrefForPage={href} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ResultsHeader", () => {
  test("singular and plural counts", () => {
    const { rerender, container } = render(<ResultsHeader total={1} page={1} totalPages={1} />);
    expect(container).toHaveTextContent("1 home");
    expect(container).not.toHaveTextContent("1 homes");
    rerender(<ResultsHeader total={120} page={2} totalPages={5} />);
    expect(container).toHaveTextContent("120 homes");
    expect(container).toHaveTextContent("Page 2 of 5");
  });

  test("is a polite live region", () => {
    const { container } = render(<ResultsHeader total={3} page={1} totalPages={1} />);
    expect(container.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});

describe("EmptyResults", () => {
  test("offers to clear filters only when filters are set", () => {
    const { rerender } = render(<EmptyResults hasFilters />);
    expect(screen.getByText("No homes match your search.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Clear all filters" })).toHaveAttribute("href", "/search");
    rerender(<EmptyResults hasFilters={false} />);
    expect(screen.queryByRole("link", { name: "Clear all filters" })).toBeNull();
  });
});
