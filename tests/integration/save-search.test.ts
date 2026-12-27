import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/server/db/client";
import { saveSearch, type SaveSearchInput } from "@/server/alerts/save-search";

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

beforeEach(clean);
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

let n = 0;
function input(overrides: Partial<SaveSearchInput> = {}): SaveSearchInput {
  return {
    name: "Ada Buyer",
    email: "Ada@Example.com",
    emailNormalized: "ada@example.com",
    searchName: "Franklin · 3+ beds",
    query: "city=franklin&beds=3",
    frequency: "DAILY",
    marketingConsent: false,
    submissionToken: `save-${++n}`,
    ipHash: null,
    ...overrides,
  };
}

describe("saveSearch", () => {
  test("writes the lead, inquiry, consents, subscriber, unconfirmed search, and outbox events together", async () => {
    const result = await saveSearch(db, input());
    if ("limitReached" in result) throw new Error("unexpected limit");
    expect(result.duplicate).toBe(false);

    const search = await db.savedSearch.findUniqueOrThrow({ where: { id: result.savedSearchId } });
    expect(search.confirmedAt).toBeNull();
    expect(search.query).toBe("city=franklin&beds=3");
    expect(search.frequency).toBe("DAILY");

    expect(await db.lead.count()).toBe(1);
    const inquiry = await db.inquiry.findFirstOrThrow();
    expect(inquiry.type).toBe("ALERT_REQUEST");
    expect(await db.alertSubscriber.count()).toBe(1);
    const consents = await db.consentRecord.findMany({ orderBy: { kind: "asc" } });
    expect(consents.map((c) => [c.kind, c.granted, c.textVersion])).toEqual([
      ["marketing_email", false, "marketing-email-v1"],
      ["search_alerts", true, "search-alerts-v1"],
    ]);
    const events = (await db.outboxEvent.findMany()).map((e) => e.type).sort();
    expect(events).toEqual(["crm.sync_inquiry", "email.agent_notification", "email.alert_confirmation"]);
    const activity = await db.activity.findFirstOrThrow();
    expect(activity.summary).toBe("Saved search: Franklin · 3+ beds");
  });

  test("the same submission twice is a duplicate and writes nothing new", async () => {
    const first = await saveSearch(db, input({ submissionToken: "same" }));
    const again = await saveSearch(db, input({ submissionToken: "same" }));
    if ("limitReached" in first || "limitReached" in again) throw new Error("unexpected limit");
    expect(again).toEqual({ savedSearchId: first.savedSearchId, duplicate: true });
    expect(await db.savedSearch.count()).toBe(1);
    expect(await db.outboxEvent.count()).toBe(3);
  });

  test("the 11th saved search is refused and nothing is written", async () => {
    for (let i = 0; i < 10; i++) await saveSearch(db, input());
    const before = { searches: await db.savedSearch.count(), inquiries: await db.inquiry.count(), outbox: await db.outboxEvent.count() };
    expect(await saveSearch(db, input())).toEqual({ limitReached: true });
    expect({ searches: await db.savedSearch.count(), inquiries: await db.inquiry.count(), outbox: await db.outboxEvent.count() }).toEqual(before);
  });

  test("a second save for a confirmed subscriber adds a new unconfirmed search and leaves the first alone", async () => {
    const first = await saveSearch(db, input());
    if ("limitReached" in first) throw new Error("unexpected limit");
    const confirmedAt = new Date("2026-11-27T12:00:00Z");
    await db.savedSearch.update({ where: { id: first.savedSearchId }, data: { confirmedAt } });

    const second = await saveSearch(db, input({ searchName: "Brentwood", query: "city=brentwood" }));
    if ("limitReached" in second) throw new Error("unexpected limit");
    expect(await db.alertSubscriber.count()).toBe(1);
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: first.savedSearchId } })).confirmedAt).toEqual(confirmedAt);
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: second.savedSearchId } })).confirmedAt).toBeNull();
  });

  test("an existing lead with the same email is reused", async () => {
    await saveSearch(db, input());
    await saveSearch(db, input({ email: "  ADA@example.com ", emailNormalized: "ada@example.com" }));
    expect(await db.lead.count()).toBe(1);
  });
});
