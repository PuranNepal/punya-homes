import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const isDesktop = (name: string) => name === "desktop";
// The form token enforces a 3-second minimum fill time; submitting sooner is silently dropped.
const MIN_FILL_MS = 3200;
const MAIL_TIMEOUT_MS = 20_000;
const SENT_OK = "Thank you — your message has been sent. Punya will get back to you soon.";
const NEUTRAL = "If that email has saved searches, we've sent a link to manage them.";

type StoredMail = { to: string; subject: string; text: string; tag: string; headers?: Record<string, string> };

test.beforeEach(async ({ page }) => {
  const n = Math.floor(Math.random() * 250) + 1;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${n}` });
});

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

/** Messages the dev file provider wrote for one recipient. */
function mailsTo(to: string): StoredMail[] {
  const dir = path.join(process.cwd(), ".dev-mail");
  let names: string[] = [];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const out: StoredMail[] = [];
  for (const name of names) {
    try {
      const m = JSON.parse(readFileSync(path.join(dir, name), "utf8")) as StoredMail;
      if (m.to === to) out.push(m);
    } catch {
      // a file being written right now
    }
  }
  return out;
}
async function waitForMail(to: string, tag: string, count = 1): Promise<StoredMail[]> {
  await expect.poll(() => mailsTo(to).filter((m) => m.tag === tag).length, { timeout: MAIL_TIMEOUT_MS }).toBeGreaterThanOrEqual(count);
  return mailsTo(to).filter((m) => m.tag === tag);
}
const linkIn = (text: string, route: string) => {
  const url = new RegExp(`https?://[^\\s]+${route}/[^\\s]+`).exec(text)?.[0];
  if (!url) throw new Error(`no ${route} link in the email`);
  return new URL(url).pathname;
};
const run = (cmd: string) => execSync(cmd, { stdio: "pipe", timeout: 90_000 }).toString();

async function agentMailCount(request: APIRequestContext, needle: string) {
  const html = await (await request.get("/dev/mail")).text();
  return html.split(`>${needle}</a>`).length - 1;
}
async function saveFirstTwoHomes(page: Page) {
  await page.goto("/search");
  const hearts = page.getByRole("button", { name: /^Save .* to saved homes$/ });
  await hearts.nth(0).click();
  await hearts.nth(1).click();
  await expect(page.getByRole("link", { name: "Saved homes (2)" })).toBeVisible();
}

test.describe("saved homes", () => {
  test("heart a home, see it on /saved after a reload, then remove it", async ({ page }) => {
    await page.goto("/");
    const card = page.getByTestId("featured-grid").locator(":scope > li").first();
    await card.getByRole("button", { name: /^Save .* to saved homes$/ }).click();
    await expect(page.getByRole("link", { name: "Saved homes (1)" })).toBeVisible();

    await page.getByRole("link", { name: "Saved homes (1)" }).click();
    await expect(page).toHaveURL(/\/saved$/);
    await expect(page.getByText("Saved homes are kept on this device only.")).toBeVisible();
    const remove = page.getByRole("button", { name: /^Remove .* from saved homes$/ });
    await expect(remove).toHaveCount(1);

    await page.reload();
    await expect(remove).toHaveCount(1);
    await remove.click();
    await expect(page.getByText("You haven't saved any homes yet.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Saved homes", exact: true })).toBeVisible();
  });

  test("a saved home that no longer exists can be removed", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() =>
      localStorage.setItem("punya.saved.v1", JSON.stringify([{ providerKey: "mock", listingId: "demo-9999" }])),
    );
    await page.goto("/saved");
    await expect(page.getByText("This home is no longer available.")).toBeVisible();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("You haven't saved any homes yet.")).toBeVisible();
  });

  test("send saved homes to Punya", async ({ page, request }, info) => {
    test.skip(!isDesktop(info.project.name), "desktop only");
    const name = `E2E Saved ${unique()}`;
    await saveFirstTwoHomes(page);
    await page.goto("/saved");
    const started = Date.now();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Email", { exact: true }).fill(`saved-${unique()}@example.test`);
    await page.waitForTimeout(Math.max(0, MIN_FILL_MS - (Date.now() - started)));
    await page.getByRole("button", { name: "Send to Punya" }).click();
    await expect(page.getByRole("status")).toHaveText(SENT_OK);
    await expect.poll(() => agentMailCount(request, `New saved homes list: ${name}`), { timeout: MAIL_TIMEOUT_MS }).toBe(1);
  });
});

test.describe("home alerts", () => {
  test("save, confirm, get an alert, unsubscribe", async ({ page }, info) => {
    test.skip(!isDesktop(info.project.name), "desktop only: changes shared demo data");
    test.setTimeout(180_000);
    const email = `alerts-${unique()}@example.test`;

    // 1. Save the search.
    await page.goto("/search?city=franklin");
    await page.getByRole("button", { name: "Save this search" }).click();
    const dialog = page.getByRole("dialog", { name: "Get alerts for this search" });
    const started = Date.now();
    await dialog.getByLabel("Name", { exact: true }).fill("E2E Alerts");
    await dialog.getByLabel("Email", { exact: true }).fill(email);
    await dialog.getByLabel("How often").selectOption("instant");
    await dialog.getByLabel("Email me when new homes match this search").check();
    await page.waitForTimeout(Math.max(0, MIN_FILL_MS - (Date.now() - started)));
    await dialog.getByRole("button", { name: "Save search" }).click();
    await expect(dialog.getByText(/Check your email to confirm your alerts\. We sent a link to a\*\*\*@example\.test\./)).toBeVisible();

    // 2. Opening the confirmation link changes nothing; the button confirms.
    const [confirmation] = await waitForMail(email, "alert_confirmation");
    await page.goto(linkIn(confirmation!.text, "/alerts/confirm"));
    await expect(page.getByRole("heading", { name: "Confirm your home alerts" })).toBeVisible();
    await page.getByRole("button", { name: "Confirm alerts" }).click();
    await expect(page.getByText("Your alerts are on.")).toBeVisible();

    // 3. A new matching home → one alert; running again → no second alert.
    run("pnpm -s demo:add-listing --city franklin");
    run("pnpm -s alerts:run");
    const [alert] = await waitForMail(email, "search_alert");
    expect(alert!.subject).toMatch(/^New homes for your search: /);
    expect(alert!.headers?.["List-Unsubscribe"]).toMatch(/^<https?:\/\/.+\/one-click>$/);
    expect(alert!.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    run("pnpm -s alerts:run");
    expect(mailsTo(email).filter((m) => m.tag === "search_alert")).toHaveLength(1);

    // 4. Unsubscribe from the alert's link; later new homes send nothing.
    await page.goto(linkIn(alert!.text, "/alerts/unsubscribe"));
    await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
    await expect(page.getByText(/^You've been unsubscribed from ".+"\.$/)).toBeVisible();
    run("pnpm -s demo:add-listing --city franklin");
    run("pnpm -s alerts:run");
    expect(mailsTo(email).filter((m) => m.tag === "search_alert")).toHaveLength(1);
  });

  test("a bad link says so", async ({ page }) => {
    await page.goto("/alerts/confirm/garbage");
    await expect(page.getByRole("heading", { name: "This link is no longer valid." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/alerts/manage");
  });

  test("asking for a manage link never reveals whether the email is known", async ({ page }) => {
    await page.goto("/alerts/manage");
    const started = Date.now();
    await page.getByLabel("Email", { exact: true }).fill(`nobody-${unique()}@example.test`);
    await page.waitForTimeout(Math.max(0, MIN_FILL_MS - (Date.now() - started)));
    await page.getByRole("button", { name: "Email me a link" }).click();
    await expect(page.getByRole("status")).toHaveText(NEUTRAL);
  });
});
