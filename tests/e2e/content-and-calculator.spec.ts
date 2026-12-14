import { expect, test } from "@playwright/test";

const PAGES = ["/", "/search", "/buy", "/mortgage-calculator", "/about", "/contact", "/privacy", "/terms", "/fair-housing", "/accessibility"];

test.describe("every nav and footer page works", () => {
  for (const path of PAGES) {
    test(`${path} has a heading and a description, and is not a stub`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await expect(page.getByText("This page is coming in a later build phase.")).toHaveCount(0);
      const description = await page.locator('meta[name="description"]').getAttribute("content");
      expect(description?.trim()).toBeTruthy();
    });
  }
});

test.describe("mortgage calculator", () => {
  test("opened from a listing, it starts at that price and reacts to the rate", async ({ page }) => {
    await page.goto("/homes/demo-0001/x");
    await page.getByRole("link", { name: "Estimate payment" }).click();
    await expect(page).toHaveURL(/\/mortgage-calculator\?price=\d+/);
    const price = Number(new URL(page.url()).searchParams.get("price"));
    await expect(page.getByLabel("Home price", { exact: true })).toHaveValue(Math.round(price).toLocaleString("en-US"));
    const total = page.getByTestId("mortgage-total");
    await expect(total).toHaveText(/^\$[\d,]+$/);
    const before = await total.textContent();
    await page.getByLabel("Interest rate", { exact: true }).fill("7");
    await expect(total).not.toHaveText(before ?? "");
  });

  test("a bad price in the link falls back, and clearing the price shows an error", async ({ page }) => {
    await page.goto("/mortgage-calculator?price=abc");
    const input = page.getByLabel("Home price", { exact: true });
    await expect(input).toHaveValue("400,000");
    await input.fill("");
    await expect(page.getByText("Please enter a home price.")).toBeVisible();
    await expect(page.getByTestId("mortgage-total")).toHaveText("—");
  });

  test("fits a phone screen without sideways scrolling", async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "phone only");
    await page.goto("/mortgage-calculator");
    const [scroll, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(scroll).toBeLessThanOrEqual(width);
  });
});
