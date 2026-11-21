import { expect, test } from "@playwright/test";

test.describe("homepage (private development mode)", () => {
  test("responds with noindex header", async ({ request }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  });

  test("robots.txt disallows everything", async ({ request }) => {
    const body = await (await request.get("/robots.txt")).text();
    expect(body).toContain("Disallow: /");
  });

  test("shows headline, brokerage identification, and banners", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Your Next Home Starts Here" })).toBeVisible();
    await expect(page.locator("header")).toContainText("Realty ONE Group Music City");
    await expect(page.locator("footer")).toContainText("Realty ONE Group Music City");
    await expect(page.getByText("Demo data — fictional listings.", { exact: false })).toBeVisible();
    await expect(page.getByText("PRIVATE PREVIEW", { exact: false })).toBeVisible();
  });

  test("every featured card is badged DEMO", async ({ page }) => {
    await page.goto("/");
    const cards = page.getByTestId("featured-grid").locator(":scope > li");
    await expect(cards).toHaveCount(6);
    for (const card of await cards.all()) {
      await expect(card.getByText("DEMO", { exact: true })).toBeVisible();
    }
  });

  test("quick search builds a clean URL", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("textbox", { name: "Location" }).fill("Franklin");
    await page.getByLabel("Bedrooms").selectOption("3");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/search\?q=Franklin&beds=3$/);
  });

  test("location card opens search with that city", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("region", { name: /Popular locations/ }).getByRole("link", { name: /Brentwood/ }).click();
    await expect(page).toHaveURL(/\/search\?city=brentwood$/);
  });

  test("navigation reaches About Punya", async ({ page, isMobile }, testInfo) => {
    await page.goto("/");
    const primary = page.getByRole("navigation", { name: "Primary" });
    if (isMobile || testInfo.project.name === "tablet") {
      await expect(primary).toBeHidden();
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "About Punya" }).click();
    } else {
      await primary.getByRole("link", { name: "About Punya" }).click();
    }
    await expect(page).toHaveURL(/\/about$/);
  });

  test("page has no horizontal overflow", async ({ page }) => {
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
