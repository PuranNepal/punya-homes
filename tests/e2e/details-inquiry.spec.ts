import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const isDesktop = (name: string) => name === "desktop";

const SHOWING_OK = "Your showing request has been received. Punya will contact you to confirm availability.";
const OTHER_OK = "Thank you — your message has been sent. Punya will get back to you soon.";
// The form token enforces a 3-second minimum fill time; submitting sooner is silently dropped.
const MIN_FILL_MS = 3200;
// Emails are sent after the response. The dev database uses one connection per process
// (DATABASE_POOL_MAX), so under the parallel run delivery can take several seconds.
const MAIL_TIMEOUT_MS = 20_000;

/** Today plus `days`, as YYYY-MM-DD in Chicago (the site's reference time zone). */
function chicagoDateAhead(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Each test acts as its own visitor, so the per-IP and per-email submission limits never couple tests together.
function uniqueEmail() {
  return `buyer-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
}

test.beforeEach(async ({ page }) => {
  const n = Math.floor(Math.random() * 250) + 1;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `198.51.100.${n}` });
});

function uniqueName(label: string) {
  return `E2E ${label} ${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

async function mailCount(request: APIRequestContext, needle: string) {
  const res = await request.get("/dev/mail");
  const html = await res.text();
  // Count table rows only: the page's embedded RSC payload repeats each subject.
  return html.split(`>${needle}</a>`).length - 1;
}

async function fillShowing(page: Page, name: string) {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(uniqueEmail());
  await page.getByLabel("Preferred showing date").fill(chicagoDateAhead(3));
  await page.getByLabel("Preferred time").selectOption("afternoon");
}

test.describe("details page", () => {
  test("homepage card opens the details page", async ({ page }) => {
    await page.goto("/");
    const card = page.getByTestId("featured-grid").locator(":scope > li").first();
    const street = (await card.locator("p.font-medium").first().innerText()).trim();
    expect(street).not.toBe("");
    await card.getByRole("link", { name: /View Details/ }).click();
    await expect(page).toHaveURL(/\/homes\/demo-[^/]+\/[^/]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(street);
    await expect(page.getByText("DEMO", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/MLS #DEMO-/).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Listing attribution" })).toBeVisible();
    await expect(page.getByText("Demo listing — fictional, not an MLS record.")).toBeVisible();
  });

  test("wrong slug redirects to the canonical one; unknown id is friendly", async ({ page }) => {
    await page.goto("/homes/demo-0001/wrong");
    await expect(page).toHaveURL(/\/homes\/demo-0001\/(?!wrong$)[^/]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/homes/nope/x");
    await expect(page.getByText("This home is no longer available.")).toBeVisible();
  });

  test("gallery viewer opens, advances, and closes", async ({ page }, info) => {
    test.skip(!isDesktop(info.project.name), "desktop only");
    await page.goto("/homes/demo-0001/x");
    await page.getByRole("button", { name: /View all \d+ photos/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/^1 \/ \d+$/)).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(dialog.getByText(/^2 \/ \d+$/)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("similar homes lists other homes, never the current one", async ({ page }) => {
    await page.goto("/homes/demo-0001/x");
    const section = page.locator("section", { has: page.getByRole("heading", { name: "Similar homes" }) });
    await expect(section.getByRole("heading", { name: "Similar homes" })).toBeVisible();
    const links = section.getByRole("link", { name: /View Details/ });
    expect(await links.count()).toBeGreaterThanOrEqual(1);
    for (const href of await links.evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""))) {
      expect(href).not.toContain("/homes/demo-0001/");
    }
  });
});

test.describe("inquiry forms", () => {
  test("showing request succeeds and sends the agent notification", async ({ page, request }) => {
    const name = uniqueName("showing");
    await page.goto("/homes/demo-0001/x?inquiry=showing");
    await fillShowing(page, name);
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Request a Showing" }).click();
    await expect(page.getByRole("status")).toHaveText(SHOWING_OK);
    await expect.poll(() => mailCount(request, `New showing request: ${name}`), { timeout: MAIL_TIMEOUT_MS }).toBe(1);
  });

  test("a question sent after a showing request on another tab is also delivered", async ({ page, request }) => {
    const showingName = uniqueName("tab-showing");
    const questionName = uniqueName("tab-question");
    await page.goto("/homes/demo-0001/x?inquiry=showing");
    await fillShowing(page, showingName);
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Request a Showing" }).click();
    await expect(page.getByRole("status")).toHaveText(SHOWING_OK);

    await page.getByRole("tab", { name: "Ask a Question" }).click();
    await page.getByLabel("Name", { exact: true }).fill(questionName);
    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail());
    await page.getByLabel("Your question").fill("Is the yard fenced?");
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Send Question" }).click();
    await expect(page.getByRole("status")).toHaveText(OTHER_OK);

    await expect.poll(() => mailCount(request, `New showing request: ${showingName}`), { timeout: MAIL_TIMEOUT_MS }).toBe(1);
    await expect.poll(() => mailCount(request, `New question: ${questionName}`), { timeout: MAIL_TIMEOUT_MS }).toBe(1);
  });

  test("missing contact shows an error and keeps the typed name", async ({ page }) => {
    const name = uniqueName("invalid");
    await page.goto("/homes/demo-0001/x?inquiry=showing");
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Request a Showing" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Please fix the following" })).toContainText(
      "Please enter an email address or a phone number.",
    );
    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name);
  });

  test("double-clicking submit sends exactly one request", async ({ page, request }, info) => {
    test.skip(!isDesktop(info.project.name), "desktop only");
    const name = uniqueName("double");
    await page.goto("/homes/demo-0001/x?inquiry=showing");
    await fillShowing(page, name);
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Request a Showing" }).dblclick();
    await expect(page.getByRole("status")).toHaveText(SHOWING_OK);
    await expect.poll(() => mailCount(request, `New showing request: ${name}`), { timeout: MAIL_TIMEOUT_MS }).toBe(1);
    // Give any stray second delivery time to appear, then confirm it did not.
    await page.waitForTimeout(1500);
    expect(await mailCount(request, `New showing request: ${name}`)).toBe(1);
  });

  test("mobile contact bar jumps to the showing form", async ({ page }, info) => {
    test.skip(isDesktop(info.project.name), "contact bar is below the lg breakpoint");
    await page.goto("/homes/demo-0001/x?inquiry=message");
    const bar = page.locator("[data-mobile-contact-bar]");
    await expect(bar).toBeVisible();
    await bar.getByRole("link", { name: "Schedule a Showing" }).click();
    const submit = page.getByRole("button", { name: "Request a Showing" });
    await expect(submit).toBeVisible();
    await expect(page.getByLabel("Preferred showing date")).toBeVisible();
    await expect(page.locator("#contact-punya")).toBeInViewport();
  });

  test("contact page consultation shows generic success copy", async ({ page }) => {
    const name = uniqueName("consult");
    await page.goto("/contact?type=consultation");
    await expect(page.getByRole("button", { name: "Request Consultation" })).toBeVisible();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail());
    await page.waitForTimeout(MIN_FILL_MS);
    await page.getByRole("button", { name: "Request Consultation" }).click();
    await expect(page.getByRole("status")).toHaveText(OTHER_OK);
  });
});
