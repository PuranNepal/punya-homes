import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import type { Listing } from "@/domain/listing";
import { parseEnv } from "@/server/config/env";
import { LocalCrmProvider } from "@/server/crm/local-crm";
import { getDb } from "@/server/db/client";
import type { EmailMessage, EmailProvider } from "@/server/email/email-provider";
import { processOutbox } from "@/server/leads/process-outbox";
import { StaticDemoListingSource } from "@/server/listings/mock/demo-source";
import { generateAddedDemoListing, generateDemoListings } from "@/server/listings/mock/generate";
import { MockPropertyProvider } from "@/server/listings/mock/mock-provider";
import { saveSearch } from "@/server/alerts/save-search";
import { runAlerts, type SearchAlertPayload } from "@/server/alerts/run-alerts";
import { matchingListingIds } from "@/server/alerts/matches";
import { verifyAlertToken } from "@/server/alerts/tokens";

const db = getDb();
const SECRET = "integration-alert-secret-at-least-32-chars";
const franklin = MARKETS.find((m) => m.slug === "franklin")!;
let listings: Listing[];
const provider = () => new MockPropertyProvider(new StaticDemoListingSource(listings));
const search = (c: Parameters<MockPropertyProvider["searchProperties"]>[0]) => provider().searchProperties(c);
const DAY = 24 * 3600_000;
const T0 = new Date("2026-11-28T15:00:00Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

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
beforeEach(async () => {
  await clean();
  listings = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
});
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

let n = 0;
/** A confirmed Franklin search with the current matches as its baseline (as confirming does). */
async function confirmedSearch(frequency: "INSTANT" | "DAILY" | "WEEKLY" = "DAILY", email = "ada@example.com") {
  const saved = await saveSearch(db, {
    name: "Ada Buyer",
    email,
    emailNormalized: email,
    searchName: "Franklin",
    query: "city=franklin",
    frequency,
    marketingConsent: false,
    submissionToken: `r-${++n}`,
    ipHash: null,
  });
  if ("limitReached" in saved) throw new Error("unexpected limit");
  await db.outboxEvent.deleteMany();
  const baseline = await matchingListingIds(search, "city=franklin");
  return db.savedSearch.update({
    where: { id: saved.savedSearchId },
    data: { confirmedAt: T0, seenListingIds: baseline },
    include: { subscriber: true },
  });
}
const addFranklin = (num = 9001) => {
  const l = generateAddedDemoListing({ number: num, market: franklin, today: "2026-11-28" });
  listings = [...listings, l];
  return l;
};
const alerts = () => db.outboxEvent.findMany({ where: { type: "email.search_alert" } });

describe("runAlerts", () => {
  test("no new listings → nothing queued", async () => {
    await confirmedSearch();
    expect(await runAlerts({ db, search, now: at(0) })).toEqual({ checked: 1, queued: 0 });
    expect(await alerts()).toHaveLength(0);
  });

  test("a new matching listing is queued once; an immediate rerun queues nothing", async () => {
    await confirmedSearch("DAILY");
    const added = addFranklin();
    expect((await runAlerts({ db, search, now: at(0) })).queued).toBe(1);
    const [event] = await alerts();
    expect((event!.payload as SearchAlertPayload).listingIds).toEqual([added.ref.listingId]);
    expect((event!.payload as SearchAlertPayload).homes[0]).toMatchObject({ isDemo: true, listingId: added.ref.listingId });

    addFranklin(9002);
    // Daily: not due again an hour later.
    expect(await runAlerts({ db, search, now: at(3600_000) })).toEqual({ checked: 0, queued: 0 });
    expect(await alerts()).toHaveLength(1);
    // Due the next day, with only the newer listing.
    expect((await runAlerts({ db, search, now: at(DAY + 1) })).queued).toBe(1);
    const ids = (await alerts()).map((e) => (e.payload as SearchAlertPayload).listingIds);
    expect(ids).toContainEqual(["demo-9002"]);
  });

  test("two runs at once never queue the same alert twice", async () => {
    await confirmedSearch("INSTANT");
    addFranklin();
    await Promise.all([runAlerts({ db, search, now: at(0) }), runAlerts({ db, search, now: at(0) })]);
    expect(await alerts()).toHaveLength(1);
  });

  test("paused, unconfirmed, deleted and unsubscribed searches are never queued", async () => {
    const paused = await confirmedSearch("INSTANT", "p@example.com");
    await db.savedSearch.update({ where: { id: paused.id }, data: { pausedAt: T0 } });
    const unconfirmed = await confirmedSearch("INSTANT", "u@example.com");
    await db.savedSearch.update({ where: { id: unconfirmed.id }, data: { confirmedAt: null } });
    const deleted = await confirmedSearch("INSTANT", "d@example.com");
    await db.savedSearch.update({ where: { id: deleted.id }, data: { deletedAt: T0 } });
    const unsub = await confirmedSearch("INSTANT", "x@example.com");
    await db.alertSubscriber.update({ where: { id: unsub.subscriberId }, data: { unsubscribedAt: T0 } });
    addFranklin();
    expect(await runAlerts({ db, search, now: at(0) })).toEqual({ checked: 0, queued: 0 });
  });

  test("a listing that disappears and comes back is not sent again", async () => {
    await confirmedSearch("INSTANT");
    const added = addFranklin();
    await runAlerts({ db, search, now: at(0) });
    listings = listings.filter((l) => l !== added);
    await runAlerts({ db, search, now: at(1000) });
    listings = [...listings, added];
    await runAlerts({ db, search, now: at(2000) });
    expect(await alerts()).toHaveLength(1);
  });
});

describe("search alert email via the outbox", () => {
  const links = { secret: SECRET, site: parseEnv({ SITE_URL: "https://demo.example.app" }) };
  function capture() {
    const sent: EmailMessage[] = [];
    const email: EmailProvider = { key: "fake", send: async (m) => void sent.push(m) };
    return { sent, email };
  }
  const run = (email: EmailProvider) =>
    processOutbox({ db, email, crm: new LocalCrmProvider(), settings: SITE_DEFAULTS, agentEmail: null, links, now: new Date(Date.now() + 1000) });

  test("has absolute links, both List-Unsubscribe headers, the demo label and no marketing", async () => {
    const s = await confirmedSearch("INSTANT");
    addFranklin();
    await runAlerts({ db, search, now: new Date() });
    const { sent, email } = capture();
    await run(email);
    const m = sent.find((x) => x.tag === "search_alert")!;
    expect(m.to).toBe("ada@example.com");
    expect(m.subject).toBe("New homes for your search: Franklin");
    expect(m.text).toContain("Demo listing — fictional");
    expect(m.text).toContain("https://demo.example.app/homes/demo-9001/");
    expect(m.text).toMatch(/Manage your alerts: https:\/\/demo\.example\.app\/alerts\/manage\/\S+/);
    expect(m.text).toContain("Realty ONE Group Music City");
    expect(m.text.toLowerCase()).not.toMatch(/offer|discount|free |sale ends|limited time/);
    expect(m.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const oneClick = /^<https:\/\/demo\.example\.app\/alerts\/unsubscribe\/([^/]+)\/one-click>$/.exec(m.headers!["List-Unsubscribe"]!);
    expect(verifyAlertToken(oneClick![1]!, "unsubscribe", SECRET, new Date())).toMatchObject({ savedSearchId: s.id });
  });

  test("a search paused after the alert was queued is not emailed", async () => {
    const s = await confirmedSearch("INSTANT");
    addFranklin();
    await runAlerts({ db, search, now: new Date() });
    await db.savedSearch.update({ where: { id: s.id }, data: { pausedAt: new Date() } });
    const { sent, email } = capture();
    await run(email);
    expect(sent.some((x) => x.tag === "search_alert")).toBe(false);
  });

  test("more than 10 new homes shows 10 and a see-all link", async () => {
    await confirmedSearch("INSTANT");
    for (let i = 0; i < 12; i++) addFranklin(9100 + i);
    await runAlerts({ db, search, now: new Date() });
    const [event] = await alerts();
    expect((event!.payload as SearchAlertPayload).homes).toHaveLength(10);
    const { sent, email } = capture();
    await run(email);
    expect(sent.find((x) => x.tag === "search_alert")!.text).toContain("and 2 more — see all: https://demo.example.app/search?city=franklin");
  });
});
