import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { Header } from "@/components/layout/Header";
import { SITE_DEFAULTS } from "@/config/site-defaults";

const NAV = ["Home", "Search Homes", "Buy a Home", "Mortgage Calculator", "About Punya", "Contact"];

describe("Header", () => {
  test("primary nav lists the 6 links in order", () => {
    render(<Header settings={SITE_DEFAULTS} showPlaceholders={false} />);
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(NAV);
  });

  test("Find Your Home goes to search", () => {
    render(<Header settings={SITE_DEFAULTS} showPlaceholders={false} />);
    expect(screen.getAllByRole("link", { name: "Find Your Home" })[0]).toHaveAttribute("href", "/search");
  });

  test("wordmark links home", () => {
    render(<Header settings={SITE_DEFAULTS} showPlaceholders={false} />);
    expect(screen.getByRole("link", { name: "PUNYA HOMES" })).toHaveAttribute("href", "/");
  });

  test("mobile menu toggles open and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<Header settings={SITE_DEFAULTS} showPlaceholders={false} />);
    const toggle = screen.getByRole("button", { name: "Menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const mobileNav = screen.getByRole("navigation", { name: "Mobile" });
    expect(within(mobileNav).getByRole("link", { name: "About Punya" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });
});
