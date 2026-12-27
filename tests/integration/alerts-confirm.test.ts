import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/db/client";
import { saveSearch } from "@/server/alerts/save-search";
import { CONFIRM_LINK_TTL_MS, signAlertToken } from "@/server/alerts/tokens";
import { confirmSavedSearch, findSearchForConfirm } from "@/server/alerts/confirm";

const SECRET = "integration-alert-secret-at-least-32-chars";
const db = getDb();

async function clean() {
  await db.savedSearch.deleteMany();
  await db.alertSubscriber.deleteMany();
  await db.dataDeletionRequest.deleteMany();
  await db.outboxEvent.deleteMany();
  await db.consentRecord.deleteMany();
  await db.activity.deleteMany();
  await db.showingRequest.deleteMany();
  await db.inquiry.deleteMany();
  await db.followUpTask.deleteMany();
  await db.lead.deleteMany();
}
beforeAll(() => {
  vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET);
});
beforeEach(clean);
afterAll(async () => {
  await clean();
  vi.unstubAllEnvs();
  await db.$disconnect();
});

let n = 0;
async function newSearch() {
  const saved = await saveSearch(db, {
    name: "Ada Buyer",
    email: "ada@example.com",
    emailNormalized: "ada@example.com",
    searchName: "Franklin",
    query: "city=franklin",
    frequency: "DAILY",
    marketingConsent: false,
    submissionToken: `c-${++n}`,
    ipHash: null,
  });
  if ("limitReached" in saved) throw new Error("unexpected limit");
  return saved.savedSearchId;
}
const confirmToken = (savedSearchId: string, now = new Date()) =>
  signAlertToken({ kind: "confirm", savedSearchId, expiresAt: now.getTime() + CONFIRM_LINK_TTL_MS }, SECRET);
const matchIds = async () => ["demo-0001", "demo-0002"];

describe("confirming a saved search", () => {
  test("looking the link up changes nothing", async () => {
    const id = await newSearch();
    expect(await findSearchForConfirm(db, confirmToken(id), SECRET, new Date())).not.toBeNull();
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id } })).confirmedAt).toBeNull();
  });

  test("confirming sets confirmedAt and records the current matches as the baseline", async () => {
    const id = await newSearch();
    const result = await confirmSavedSearch(db, { token: confirmToken(id), secret: SECRET, now: new Date(), matchIds });
    expect(result?.status).toBe("confirmed");
    const search = await db.savedSearch.findUniqueOrThrow({ where: { id } });
    expect(search.confirmedAt).not.toBeNull();
    expect(search.seenListingIds).toEqual(["demo-0001", "demo-0002"]);
  });

  test("confirming twice is harmless", async () => {
    const id = await newSearch();
    await confirmSavedSearch(db, { token: confirmToken(id), secret: SECRET, now: new Date(), matchIds });
    const first = (await db.savedSearch.findUniqueOrThrow({ where: { id } })).confirmedAt;
    const again = await confirmSavedSearch(db, { token: confirmToken(id), secret: SECRET, now: new Date(), matchIds: async () => ["demo-0009"] });
    expect(again?.status).toBe("already");
    const search = await db.savedSearch.findUniqueOrThrow({ where: { id } });
    expect(search.confirmedAt).toEqual(first);
    expect(search.seenListingIds).toEqual(["demo-0001", "demo-0002"]);
  });

  test("an expired link is rejected", async () => {
    const id = await newSearch();
    const old = new Date(Date.now() - CONFIRM_LINK_TTL_MS - 60_000);
    expect(await findSearchForConfirm(db, confirmToken(id, old), SECRET, new Date())).toBeNull();
    expect(await confirmSavedSearch(db, { token: confirmToken(id, old), secret: SECRET, now: new Date(), matchIds })).toBeNull();
  });

  test("a deleted search is rejected", async () => {
    const id = await newSearch();
    await db.savedSearch.update({ where: { id }, data: { deletedAt: new Date() } });
    expect(await findSearchForConfirm(db, confirmToken(id), SECRET, new Date())).toBeNull();
  });

  test("confirming turns alerts back on for someone who had unsubscribed from all", async () => {
    const id = await newSearch();
    const { subscriberId } = await db.savedSearch.findUniqueOrThrow({ where: { id } });
    await db.alertSubscriber.update({ where: { id: subscriberId }, data: { unsubscribedAt: new Date() } });
    await confirmSavedSearch(db, { token: confirmToken(id), secret: SECRET, now: new Date(), matchIds });
    expect((await db.alertSubscriber.findUniqueOrThrow({ where: { id: subscriberId } })).unsubscribedAt).toBeNull();
  });
});

describe("confirmation page (GET)", () => {
  test("shows the Confirm button and leaves the search unconfirmed", async () => {
    const id = await newSearch();
    const { default: Page } = await import("@/app/alerts/confirm/[token]/page");
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ token: confirmToken(id) }) } as never));
    expect(html).toContain("Confirm your home alerts");
    expect(html).toContain("Confirm alerts");
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id } })).confirmedAt).toBeNull();
  });

  test("a bad link shows the invalid-link page", async () => {
    const { default: Page } = await import("@/app/alerts/confirm/[token]/page");
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ token: "garbage" }) } as never));
    expect(html).toContain("This link is no longer valid.");
    expect(html).toContain('href="/alerts/manage"');
  });
});
