import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { Button } from "@/components/ui/Button";

describe("Button", () => {
  test("with href renders a link", () => {
    render(<Button href="/search">Find Your Home</Button>);
    expect(screen.getByRole("link", { name: "Find Your Home" })).toHaveAttribute("href", "/search");
  });

  test("without href renders a type=button button", () => {
    render(<Button>Search</Button>);
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("type", "button");
  });

  test("submit type is respected", () => {
    render(<Button type="submit">Search</Button>);
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("type", "submit");
  });

  test("gold variant has an accessible name", () => {
    render(<Button variant="gold">Schedule a Buyer Consultation</Button>);
    expect(screen.getByRole("button", { name: "Schedule a Buyer Consultation" })).toBeInTheDocument();
  });
});
