import { expect, test, type Page } from "@playwright/test";

const isDesktop = (name: string) => name === "desktop";

function resultCards(page: Page) {
  return page.getByTestId("search-results").locator(":scope > li");
}

async function priceOf(card: ReturnType<typeof resultCards>) {
  const text = await card.locator("p.font-heading").first().innerText();
  return Number(text.replace(/[^0-9]/g, ""));
}

test.describe("search", () => {
  test("junk URL is cleaned up", async ({ page }) => {
    await page.goto("/search?beds=abc&minPrice=900000&maxPrice=100000");
    await expect(page).toHaveURL(/\/search\?minPrice=100000&maxPrice=900000$/);
    await expect(page.getByText(/\d+ homes?/).first()).toBeVisible();
  });

  test("every result card is badged DEMO", async ({ page }) => {
    await page.goto("/search");
    const cards = resultCards(page);
    await expect(cards.first()).toBeVisible();
    const count = await cards.count();
    expect(count).toBe(24);
    for (const card of await cards.all()) await expect(card.getByText("DEMO", { exact: true })).toBeVisible();
  });

  test("empty results offer to clear filters", async ({ page }) => {
    await page.goto("/search?city=columbia&minPrice=5000000");
    await expect(page.getByText("No homes match your search.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Clear all filters" })).toBeVisible();
  });

  test("sorting by lowest price orders the cards", async ({ page }) => {
    await page.goto("/search?sort=price_asc");
    const cards = resultCards(page);
    expect(await priceOf(cards.nth(0))).toBeLessThanOrEqual(await priceOf(cards.nth(1)));
  });

  test("sort select updates the URL", async ({ page }) => {
    await page.goto("/search");
    await page.getByLabel("Sort by").selectOption("price_desc");
    await expect(page).toHaveURL(/sort=price_desc/);
  });

  test("pagination moves to page 2 with different homes", async ({ page }) => {
    await page.goto("/search");
    const first = await resultCards(page).first().locator("a").first().getAttribute("href");
    await page.getByRole("navigation", { name: "Pagination" }).getByRole("link", { name: /Next/ }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(resultCards(page).first().locator("a").first()).not.toHaveAttribute("href", first!);
  });

  test("city landing page", async ({ page }) => {
    await page.goto("/homes-for-sale/brentwood");
    await expect(page.getByRole("heading", { level: 1, name: "Homes for Sale in Brentwood, TN" })).toBeVisible();
  });
});

test.describe("search filters (desktop)", () => {
  test.beforeEach(({}, testInfo) => test.skip(!isDesktop(testInfo.project.name), "desktop filter panel"));

  test("location filter updates the URL once and the results", async ({ page }) => {
    await page.goto("/search");
    await page.getByRole("combobox", { name: "Location" }).fill("Franklin");
    await expect(page).toHaveURL(/\/search\?q=Franklin$/);
    const cards = resultCards(page);
    await expect(cards.first()).toContainText("Franklin, TN");
    for (const card of await cards.all()) await expect(card).toContainText("Franklin, TN");
  });

  test("rapid typing ends with results for the final text", async ({ page }) => {
    await page.goto("/search");
    const box = page.getByRole("combobox", { name: "Location" });
    await box.pressSequentially("Mur");
    await page.waitForTimeout(100);
    await box.pressSequentially("freesboro");
    await expect(page).toHaveURL(/q=Murfreesboro$/);
    const cards = resultCards(page);
    await expect(cards.first()).toContainText("Murfreesboro");
    for (const card of await cards.all()) await expect(card).toContainText("Murfreesboro");
  });

  test("typing after a pause keeps going in the same box (no remount)", async ({ page }) => {
    await page.goto("/search");
    const box = page.getByRole("combobox", { name: "Location" });
    await box.pressSequentially("Mur");
    await expect(page).toHaveURL(/q=Mur$/);
    await box.pressSequentially("freesboro");
    await expect(page).toHaveURL(/q=Murfreesboro$/);
    await expect(box).toHaveValue("Murfreesboro");
    await expect(box).toBeFocused();
  });

  test("More filters stays open while changing filters", async ({ page }) => {
    await page.goto("/search");
    await page.getByText("More filters").click();
    await page.getByLabel("Garage").selectOption("2");
    await expect(page).toHaveURL(/garage=2/);
    await page.getByLabel("HOA fee (max / month)").selectOption("300");
    await expect(page).toHaveURL(/garage=2&maxHoa=300/);
  });

  test("back button restores results and filter controls", async ({ page }) => {
    await page.goto("/search");
    await page.getByLabel("Bedrooms").selectOption("4");
    await expect(page).toHaveURL(/beds=4/);
    await page.getByLabel("Bathrooms").selectOption("3");
    await expect(page).toHaveURL(/beds=4&baths=3/);
    await page.goBack();
    await expect(page).toHaveURL(/\/search\?beds=4$/);
    await expect(page.getByLabel("Bathrooms")).toHaveValue("");
    await expect(page.getByLabel("Bedrooms")).toHaveValue("4");
  });

  test("map view shows markers", async ({ page }) => {
    await page.goto("/search?city=murfreesboro");
    await page.getByRole("button", { name: "Map" }).click();
    await expect(page).toHaveURL(/view=map/);
    await expect(page.locator(".maplibregl-map")).toBeVisible();
    await expect(page.locator(".maplibregl-marker").first()).toBeVisible();
  });
});

test.describe("search filters (phone)", () => {
  test.beforeEach(({}, testInfo) => test.skip(testInfo.project.name !== "phone", "mobile filter sheet"));

  test("filter sheet stages changes and applies them", async ({ page }) => {
    await page.goto("/search");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const dialog = page.getByRole("dialog", { name: "Filters" });
    await dialog.getByLabel("Bedrooms").selectOption("3");
    const show = dialog.getByRole("button", { name: /^Show \d+ homes?$/ });
    await expect(show).toBeVisible();
    await show.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/search\?beds=3$/);
  });

  test("a number typed right before Show is applied", async ({ page }) => {
    await page.goto("/search");
    await page.getByRole("button", { name: /^Filters/ }).click();
    const dialog = page.getByRole("dialog", { name: "Filters" });
    await dialog.getByText("More filters").click();
    await dialog.getByLabel("Minimum square footage").fill("2000");
    await dialog.getByRole("button", { name: /^Show/ }).click();
    await expect(page).toHaveURL(/minSqft=2000/);
  });
});
