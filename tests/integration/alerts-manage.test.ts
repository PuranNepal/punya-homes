import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/db/client";
import { saveSearch } from "@/server/alerts/save-search";
import { signAlertToken } from "@/server/alerts/tokens";
import {
  findSearchForUnsubscribe,
  loadManage,
  requestDeletion,
  requestManageLink,
  unsubscribeAll,
  unsubscribeOne,
  updateSearch,
} from "@/server/alerts/manage";

const SECRET = "integration-alert-secret-at-least-32-chars";
const db = getDb();
const now = () => new Date();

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
beforeAll(() => vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET));
beforeEach(clean);
afterAll(async () => {
  await clean();
  vi.unstubAllEnvs();
  await db.$disconnect();
});

let n = 0;
async function newSearch(email = "ada@example.com", name = "Franklin") {
  const saved = await saveSearch(db, {
    name: "Ada Buyer",
    email,
    emailNormalized: email,
    searchName: name,
    query: "city=franklin",
    frequency: "DAILY",
    marketingConsent: false,
    submissionToken: `m-${++n}`,
    ipHash: null,
  });
  if ("limitReached" in saved) throw new Error("unexpected limit");
  const search = await db.savedSearch.findUniqueOrThrow({ where: { id: saved.savedSearchId }, include: { subscriber: true } });
  return search;
}
const manageToken = (subscriberId: string, version = 1) => signAlertToken({ kind: "manage", subscriberId, version }, SECRET);
const unsubToken = (savedSearchId: string, subscriberId: string, version = 1) =>
  signAlertToken({ kind: "unsubscribe", savedSearchId, subscriberId, version }, SECRET);

describe("manage page data", () => {
  test("lists the subscriber's live searches and changes nothing", async () => {
    const a = await newSearch();
    await newSearch("ada@example.com", "Brentwood");
    const before = await db.savedSearch.findMany({ orderBy: { id: "asc" } });
    const data = await loadManage(db, manageToken(a.subscriberId), SECRET, now());
    expect(data?.searches.map((s) => s.name).sort()).toEqual(["Brentwood", "Franklin"]);
    expect(await db.savedSearch.findMany({ orderBy: { id: "asc" } })).toEqual(before);
  });

  test("a revoked link version is rejected", async () => {
    const a = await newSearch();
    await db.alertSubscriber.update({ where: { id: a.subscriberId }, data: { tokenVersion: 2 } });
    expect(await loadManage(db, manageToken(a.subscriberId, 1), SECRET, now())).toBeNull();
  });
});

describe("editing searches", () => {
  test("rename, frequency, pause, resume, delete", async () => {
    const a = await newSearch();
    const t = manageToken(a.subscriberId);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "rename", name: "  Home in Franklin  " })).toBe(true);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "frequency", frequency: "WEEKLY" })).toBe(true);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "pause" })).toBe(true);
    let s = await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } });
    expect([s.name, s.frequency, s.pausedAt !== null]).toEqual(["Home in Franklin", "WEEKLY", true]);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "resume" })).toBe(true);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "delete" })).toBe(true);
    s = await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } });
    expect([s.pausedAt, s.deletedAt !== null]).toEqual([null, true]);
  });

  test("one subscriber's link cannot change another subscriber's search", async () => {
    const a = await newSearch("a@example.com");
    const b = await newSearch("b@example.com");
    expect(await updateSearch(db, manageToken(a.subscriberId), SECRET, now(), b.id, { type: "delete" })).toBe(false);
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: b.id } })).deletedAt).toBeNull();
  });

  test("a blank or overlong rename is refused", async () => {
    const a = await newSearch();
    const t = manageToken(a.subscriberId);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "rename", name: "   " })).toBe(false);
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "rename", name: "x".repeat(81) })).toBe(false);
  });
});

describe("unsubscribe", () => {
  test("from one search: the page lookup changes nothing, the POST unsubscribes", async () => {
    const a = await newSearch();
    const t = unsubToken(a.id, a.subscriberId);
    expect((await findSearchForUnsubscribe(db, t, SECRET, now()))?.name).toBe("Franklin");
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).toBeNull();
    expect(await unsubscribeOne(db, t, SECRET, now())).toMatchObject({ searchName: "Franklin" });
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).not.toBeNull();
  });

  test("an unsubscribe link with the wrong subscriber is rejected", async () => {
    const a = await newSearch("a@example.com");
    const b = await newSearch("b@example.com");
    expect(await unsubscribeOne(db, unsubToken(a.id, b.subscriberId), SECRET, now())).toBeNull();
  });

  test("from everything", async () => {
    const a = await newSearch();
    expect(await unsubscribeAll(db, manageToken(a.subscriberId), SECRET, now())).toBe(true);
    expect((await db.alertSubscriber.findUniqueOrThrow({ where: { id: a.subscriberId } })).unsubscribedAt).not.toBeNull();
  });
});

describe("delete my information", () => {
  test("records the request, stops everything, and revokes old links", async () => {
    const a = await newSearch();
    await newSearch("ada@example.com", "Brentwood");
    const t = manageToken(a.subscriberId);
    expect(await requestDeletion(db, t, SECRET, now())).toBe(true);
    const request = await db.dataDeletionRequest.findFirstOrThrow();
    expect(request).toMatchObject({ subscriberId: a.subscriberId, source: "alerts_manage", completedAt: null });
    expect(request.leadId).toBe(a.subscriber.leadId);
    expect(await db.savedSearch.count({ where: { deletedAt: null } })).toBe(0);
    const sub = await db.alertSubscriber.findUniqueOrThrow({ where: { id: a.subscriberId } });
    expect(sub.unsubscribedAt).not.toBeNull();
    expect(sub.tokenVersion).toBe(2);
    expect(await loadManage(db, t, SECRET, now())).toBeNull();
  });
});

describe("send me a manage link", () => {
  test("known email queues a link email; unknown email queues nothing", async () => {
    const a = await newSearch();
    await db.outboxEvent.deleteMany();
    await requestManageLink(db, "ada@example.com");
    await requestManageLink(db, "nobody@example.com");
    const events = await db.outboxEvent.findMany();
    expect(events.map((e) => [e.type, e.payload])).toEqual([["email.alert_manage_link", { subscriberId: a.subscriberId }]]);
  });

  test("someone who asked for deletion gets no link", async () => {
    const a = await newSearch();
    await requestDeletion(db, manageToken(a.subscriberId), SECRET, now());
    await db.outboxEvent.deleteMany();
    await requestManageLink(db, "ada@example.com");
    expect(await db.outboxEvent.count()).toBe(0);
  });
});

describe("pages (GET)", () => {
  test("manage page lists searches; unsubscribe page shows the button; neither changes data", async () => {
    const a = await newSearch();
    const { default: Manage } = await import("@/app/alerts/manage/[token]/page");
    const manageHtml = renderToStaticMarkup(await Manage({ params: Promise.resolve({ token: manageToken(a.subscriberId) }) } as never));
    expect(manageHtml).toContain("Franklin");
    expect(manageHtml).toContain("Unsubscribe from all alerts");
    expect(manageHtml).toContain("Delete my information");

    const { default: Unsub } = await import("@/app/alerts/unsubscribe/[token]/page");
    const unsubHtml = renderToStaticMarkup(await Unsub({ params: Promise.resolve({ token: unsubToken(a.id, a.subscriberId) }) } as never));
    expect(unsubHtml).toContain("Unsubscribe");
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).toBeNull();
  });

  test("bad tokens show the invalid-link page", async () => {
    const { default: Manage } = await import("@/app/alerts/manage/[token]/page");
    expect(renderToStaticMarkup(await Manage({ params: Promise.resolve({ token: "x.y" }) } as never))).toContain(
      "This link is no longer valid.",
    );
  });
});

describe("one-click unsubscribe (RFC 8058)", () => {
  test("POST unsubscribes, GET is not allowed", async () => {
    const a = await newSearch();
    const token = unsubToken(a.id, a.subscriberId);
    const route = await import("@/app/alerts/unsubscribe/[token]/one-click/route");
    const ctx = { params: Promise.resolve({ token }) };
    const get = await route.GET();
    expect(get.status).toBe(405);
    const post = await route.POST(new Request("http://x/", { method: "POST", body: "List-Unsubscribe=One-Click" }), ctx);
    expect(post.status).toBe(200);
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).not.toBeNull();
  });
});

describe("review fixes", () => {
  test("unsubscribe from all pauses every search; confirming a new one leaves the old ones off", async () => {
    const old = await newSearch("ada@example.com", "Old");
    await db.savedSearch.update({ where: { id: old.id }, data: { confirmedAt: new Date() } });
    await unsubscribeAll(db, manageToken(old.subscriberId), SECRET, now());
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: old.id } })).pausedAt).not.toBeNull();

    const fresh = await newSearch("ada@example.com", "New");
    const { confirmSavedSearch } = await import("@/server/alerts/confirm");
    const { CONFIRM_LINK_TTL_MS } = await import("@/server/alerts/tokens");
    const confirm = signAlertToken({ kind: "confirm", savedSearchId: fresh.id, expiresAt: Date.now() + CONFIRM_LINK_TTL_MS }, SECRET);
    await confirmSavedSearch(db, { token: confirm, secret: SECRET, now: now(), matchIds: async () => [] });

    expect((await db.alertSubscriber.findUniqueOrThrow({ where: { id: old.subscriberId } })).unsubscribedAt).toBeNull();
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: old.id } })).pausedAt).not.toBeNull();
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: fresh.id } })).pausedAt).toBeNull();
  });

  test("resuming one search after unsubscribe-from-all turns alerts back on for that search only", async () => {
    const a = await newSearch("ada@example.com", "A");
    const b = await newSearch("ada@example.com", "B");
    const t = manageToken(a.subscriberId);
    await unsubscribeAll(db, t, SECRET, now());
    expect(await updateSearch(db, t, SECRET, now(), a.id, { type: "resume" })).toBe(true);
    expect((await db.alertSubscriber.findUniqueOrThrow({ where: { id: a.subscriberId } })).unsubscribedAt).toBeNull();
    expect((await db.savedSearch.findUniqueOrThrow({ where: { id: b.id } })).pausedAt).not.toBeNull();
  });

  test("after delete-my-information, old unsubscribe links are refused too", async () => {
    const a = await newSearch();
    const u = unsubToken(a.id, a.subscriberId);
    await requestDeletion(db, manageToken(a.subscriberId), SECRET, now());
    expect(await findSearchForUnsubscribe(db, u, SECRET, now())).toBeNull();
    expect(await unsubscribeOne(db, u, SECRET, now())).toBeNull();
  });

  test("an unsubscribe token is not accepted as a manage link", async () => {
    const a = await newSearch();
    expect(await loadManage(db, unsubToken(a.id, a.subscriberId), SECRET, now())).toBeNull();
  });

  test("expired unconfirmed searches don't count toward the 10-search limit", async () => {
    const first = await newSearch();
    for (let i = 0; i < 9; i++) await newSearch("ada@example.com", `S${i}`);
    const old = new Date(Date.now() - 73 * 3600_000);
    await db.savedSearch.updateMany({ where: { subscriberId: first.subscriberId }, data: { createdAt: old } });
    await expect(newSearch("ada@example.com", "Eleventh")).resolves.toBeTruthy();
  });
});

test("a search saved before unsubscribe-from-all and confirmed after it is on", async () => {
  const pending = await newSearch("ada@example.com", "Pending");
  await unsubscribeAll(db, manageToken(pending.subscriberId), SECRET, now());
  const { confirmSavedSearch } = await import("@/server/alerts/confirm");
  const { CONFIRM_LINK_TTL_MS } = await import("@/server/alerts/tokens");
  const confirm = signAlertToken({ kind: "confirm", savedSearchId: pending.id, expiresAt: Date.now() + CONFIRM_LINK_TTL_MS }, SECRET);
  expect((await confirmSavedSearch(db, { token: confirm, secret: SECRET, now: now(), matchIds: async () => [] }))?.status).toBe("confirmed");
  const s = await db.savedSearch.findUniqueOrThrow({ where: { id: pending.id } });
  expect([s.confirmedAt !== null, s.pausedAt]).toEqual([true, null]);
});
