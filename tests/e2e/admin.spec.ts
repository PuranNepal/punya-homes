import { expect, test, type Page } from "@playwright/test";
import { linkIn, mailsTo, waitForMailSince } from "./helpers/mail";

const isDesktop = (name: string) => name === "desktop";
const ADMIN = "admin@example.test";
const SIGN_IN_SUBJECT = "Your Punya Homes admin sign-in link";
const SENT = "If that email is allowed to sign in, we've sent a sign-in link. It expires in 15 minutes.";
const EXPIRED = "That sign-in link has expired or was already used. Request a new one.";
const SHOWING_OK = "Your showing request has been received. Punya will contact you to confirm availability.";
// The form token enforces a 3-second minimum fill time; submitting sooner is silently dropped.
const MIN_FILL_MS = 3200;

const unique = () => `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

/** Today plus `days`, as YYYY-MM-DD in Chicago (the site's reference time zone). */
function chicagoDateAhead(days: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// Each test acts as its own visitor, so the per-IP sign-in and submission limits never couple tests together.
test.beforeEach(async ({ page }) => {
  const n = Math.floor(Math.random() * 250) + 1;
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `192.0.2.${n}` });
});

async function requestSignInLink(page: Page, email: string) {
  await page.goto("/admin/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByRole("status")).toHaveText(SENT);
}

test("the sign-in page is shown instead of the admin area", async ({ page }) => {
  await page.goto("/admin/leads");
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Admin sign-in" })).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
});

test("an email that is not an admin gets the same message and no email", async ({ page }, info) => {
  test.skip(!isDesktop(info.project.name), "desktop only");
  const email = `visitor-${unique()}@example.test`;
  await requestSignInLink(page, email);
  await page.waitForTimeout(2000);
  expect(mailsTo(email)).toHaveLength(0);
});

test("sign in, work a lead, sign out, link reuse fails", async ({ page }, info) => {
  test.skip(!isDesktop(info.project.name), "desktop only");
  test.setTimeout(120_000);
  const name = `E2E Buyer ${unique()}`;

  // A buyer asks for a showing.
  await page.goto("/homes/demo-0001/x?inquiry=showing");
  const started = Date.now();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`buyer-${unique()}@example.test`);
  await page.getByLabel("Preferred showing date").fill(chicagoDateAhead(3));
  await page.getByLabel("Preferred time").selectOption("afternoon");
  await page.waitForTimeout(Math.max(0, MIN_FILL_MS - (Date.now() - started)));
  await page.getByRole("button", { name: "Request a Showing" }).click();
  await expect(page.getByRole("status")).toHaveText(SHOWING_OK);

  // The admin asks for a link and opens the newest one. Opening it alone signs nobody in.
  const asked = new Date();
  await requestSignInLink(page, ADMIN);
  const mail = await waitForMailSince(ADMIN, SIGN_IN_SUBJECT, asked);
  expect(mail.text).toContain("If you didn't ask to sign in, you can ignore this email.");
  const verifyPath = linkIn(mail.text, "/admin/sign-in/verify");
  await page.goto(verifyPath);
  await expect(page).toHaveURL(/\/admin\/sign-in\/verify/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in$/);
  await page.goto(verifyPath);
  await page.getByRole("button", { name: "Sign in to Punya Homes admin" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

  // Find the lead and change its status.
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByLabel("Search name, email or phone").fill(name);
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name: "Inquiries" })).toBeVisible();
  await expect(page.getByText("Showing: Requested")).toBeVisible();
  await page.getByLabel("Change status").selectOption({ label: "Contacted" });
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByText("Status changed from Showing Requested to Contacted")).toBeVisible();

  // The request is in the showings list (oldest preferred dates first, so page through).
  await page.getByRole("link", { name: "Showings", exact: true }).click();
  const leadLink = page.getByRole("link", { name });
  await expect(page.getByText(/^Page 1 of \d+$/)).toBeVisible();
  for (let i = 0; i < 20 && (await leadLink.count()) === 0; i++) {
    const next = page.getByRole("link", { name: "Next", exact: true });
    if ((await next.count()) === 0) break;
    await next.click();
    // Wait for the next page to render before checking it, so a click never reads the old page.
    await expect(page.getByText(new RegExp(`^Page ${i + 2} of \\d+$`))).toBeVisible();
  }
  await expect(leadLink).toBeVisible();

  // Dev tools work on the local dev server.
  await page.getByRole("link", { name: "Dev tools" }).click();
  await expect(page.getByText("Development only. These tools are not available on any hosted site.")).toBeVisible();
  await page.getByRole("button", { name: "Process email outbox" }).click();
  await expect(page.getByRole("status")).toHaveText(/^Sent \d+, retrying \d+, failed \d+\.$/);

  // Sign out ends the session.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You're signed out.")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/sign-in$/);

  // The link works once only.
  await page.goto(verifyPath);
  await page.getByRole("button", { name: "Sign in to Punya Homes admin" }).click();
  await expect(page.getByText(EXPIRED)).toBeVisible();
});
