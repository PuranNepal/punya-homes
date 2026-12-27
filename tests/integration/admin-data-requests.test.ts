import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { getDb } from "@/server/db/client";
import { requestDeletion } from "@/server/alerts/manage";
import { saveSearch } from "@/server/alerts/save-search";
import { signAlertToken } from "@/server/alerts/tokens";
import { completeDeletionRequest, listDeletionRequests } from "@/server/admin/data-requests";
import { recordInquiry } from "@/server/leads/record-inquiry";
import type { InquiryRecordInput } from "@/server/leads/record-inquiry";

const SECRET = "integration-alert-secret-at-least-32-chars";
const db = getDb();
const ACTOR = "admin@example.test";
const NOW = new Date("2026-12-27T18:00:00Z");
const EMAIL = "ada.fictional@example.test";

async function clean() {
  // Foreign-key order. DemoListing is never touched.
  await db.dataDeletionRequest.deleteMany();
  await db.auditLog.deleteMany();
  await db.outboxEvent.deleteMany();
  await db.consentRecord.deleteMany();
  await db.activity.deleteMany();
  await db.followUpTask.deleteMany();
  await db.showingRequest.deleteMany();
  await db.inquiry.deleteMany();
  await db.savedSearch.deleteMany();
  await db.alertSubscriber.deleteMany();
  await db.lead.deleteMany();
}

beforeAll(() => vi.stubEnv("TOKEN_SIGNING_SECRET", SECRET));
beforeEach(clean);
afterAll(async () => {
  await clean();
  vi.unstubAllEnvs();
  await db.$disconnect();
});

const snapshot = { mlsId: "DEMO-0001", line1: "1 Main St", city: "Franklin", postalCode: "37064", price: 500000 };

function input(overrides: Partial<InquiryRecordInput>): InquiryRecordInput {
  return {
    kind: "contact",
    name: "Ada Fictional",
    email: EMAIL,
    emailNormalized: EMAIL,
    phone: "(615) 555-0100",
    phoneNormalized: "+16155550100",
    message: "Please call me about 1 Main St",
    marketingConsent: true,
    listingId: null,
    submissionToken: "unset",
    ipHash: "iphash-abc",
    listing: null,
    ...overrides,
  };
}

let seq = 0;

/** A full fictional record: lead, two inquiries (one with a showing and saved homes), consents, note, task, subscriber with two searches. */
async function seedFullRecord() {
  seq += 1;
  const showing = await recordInquiry(
    db,
    input({
      kind: "showing",
      listingId: "demo-0001",
      showing: { preferredDate: "2026-12-30", preferredTime: "afternoon" },
      submissionToken: `dr-${seq}-a`,
      listing: { providerKey: "mock", listingId: "demo-0001", found: true, snapshot },
    }),
  );
  await recordInquiry(
    db,
    input({
      kind: "saved_homes",
      message: "These are my favorites",
      preferences: { location: "Franklin", minPrice: 300000 },
      submissionToken: `dr-${seq}-b`,
      savedListings: [{ listingId: "demo-0001", found: true, snapshot }],
    }),
  );
  const leadId = showing.leadId;
  const showingRow = await db.showingRequest.findFirstOrThrow({ where: { inquiry: { leadId } } });
  await db.activity.create({ data: { leadId, kind: "note", summary: "Ada prefers evenings", actor: ACTOR } });
  await db.activity.create({
    data: { leadId, kind: "showing_note", summary: "Gate code is 1234", actor: ACTOR, showingRequestId: showingRow.id },
  });
  await db.followUpTask.create({ data: { leadId, title: "Call Ada Fictional", createdBy: ACTOR } });

  for (const name of ["Franklin", "Brentwood"]) {
    const saved = await saveSearch(db, {
      name: "Ada Fictional",
      email: EMAIL,
      emailNormalized: EMAIL,
      searchName: name,
      query: `city=${name.toLowerCase()}`,
      frequency: "DAILY",
      marketingConsent: false,
      submissionToken: `dr-${seq}-s-${name}`,
      ipHash: "iphash-abc",
    });
    if ("limitReached" in saved) throw new Error("unexpected limit");
  }
  const subscriber = await db.alertSubscriber.findUniqueOrThrow({ where: { emailNormalized: EMAIL } });
  const token = signAlertToken({ kind: "manage", subscriberId: subscriber.id, version: subscriber.tokenVersion }, SECRET);
  expect(await requestDeletion(db, token, SECRET, NOW)).toBe(true);
  const request = await db.dataDeletionRequest.findFirstOrThrow();
  return { leadId, subscriberId: subscriber.id, requestId: request.id, showingId: showingRow.id };
}

describe("completeDeletionRequest", () => {
  test("open showing requests are cancelled; finished ones are left alone", async () => {
    const { leadId, requestId, showingId } = await seedFullRecord();
    const doneInquiry = await db.inquiry.create({
      data: { leadId, type: "SHOWING_REQUEST", listingId: "demo-0001", submissionToken: "dr-done" },
    });
    const done = await db.showingRequest.create({
      data: { inquiryId: doneInquiry.id, preferredDate: "2026-12-01", preferredTime: "morning", status: "COMPLETED" },
    });
    expect((await db.showingRequest.findUniqueOrThrow({ where: { id: showingId } })).status).toBe("REQUESTED");

    expect(await completeDeletionRequest(db, ACTOR, requestId, NOW)).toBe("completed");

    expect((await db.showingRequest.findUniqueOrThrow({ where: { id: showingId } })).status).toBe("CANCELLED");
    expect((await db.showingRequest.findUniqueOrThrow({ where: { id: done.id } })).status).toBe("COMPLETED");
  });

  test("removes every piece of personal data in one go", async () => {
    const { leadId, subscriberId, requestId, showingId } = await seedFullRecord();
    expect(await db.savedSearch.count({ where: { subscriberId } })).toBe(2);

    expect(await completeDeletionRequest(db, ACTOR, requestId, NOW)).toBe("completed");

    const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead).toMatchObject({
      name: "Deleted lead",
      email: null,
      emailNormalized: null,
      phone: null,
      phoneNormalized: null,
      status: "INACTIVE",
    });

    const inquiries = await db.inquiry.findMany({ where: { leadId } });
    expect(inquiries.length).toBeGreaterThanOrEqual(2);
    for (const i of inquiries) {
      expect(i.message).toBeNull();
      expect(i.preferences).toBeNull();
      expect(i.savedListings).toBeNull();
    }
    // Not personal data: kept.
    expect(inquiries.some((i) => i.listingSnapshot !== null)).toBe(true);
    expect(await db.showingRequest.findUnique({ where: { id: showingId } })).not.toBeNull();

    const consents = await db.consentRecord.findMany({ where: { leadId } });
    expect(consents.length).toBeGreaterThan(0);
    for (const c of consents) expect(c.ipHash).toBeNull();

    const activities = await db.activity.findMany({ where: { leadId } });
    expect(activities).toHaveLength(1);
    expect(activities[0]).toMatchObject({
      kind: "deleted",
      summary: "Personal information deleted on request",
      actor: ACTOR,
    });
    expect(await db.followUpTask.count({ where: { leadId } })).toBe(0);

    expect(await db.alertSubscriber.count({ where: { id: subscriberId } })).toBe(0);
    expect(await db.savedSearch.count({ where: { subscriberId } })).toBe(0);

    const request = await db.dataDeletionRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(request.completedAt).toEqual(NOW);

    const audits = await db.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actor: ACTOR,
      action: "data_request.completed",
      targetType: "DataDeletionRequest",
      targetId: requestId,
    });
    expect(JSON.stringify(audits[0].detail ?? null)).not.toContain("@");
  });

  test("a second call returns already and changes nothing", async () => {
    const { leadId, requestId } = await seedFullRecord();
    expect(await completeDeletionRequest(db, ACTOR, requestId, NOW)).toBe("completed");
    const later = new Date(NOW.getTime() + 60_000);
    expect(await completeDeletionRequest(db, ACTOR, requestId, later)).toBe("already");
    expect((await db.dataDeletionRequest.findUniqueOrThrow({ where: { id: requestId } })).completedAt).toEqual(NOW);
    expect(await db.activity.count({ where: { leadId } })).toBe(1);
    expect(await db.auditLog.count()).toBe(1);
  });

  test("two concurrent completions: one completed, one already, one audit row", async () => {
    const { leadId, requestId } = await seedFullRecord();
    const results = await Promise.all([
      completeDeletionRequest(db, ACTOR, requestId, NOW),
      completeDeletionRequest(db, ACTOR, requestId, NOW),
    ]);
    expect([...results].sort()).toEqual(["already", "completed"]);
    expect(await db.auditLog.count()).toBe(1);
    expect(await db.activity.count({ where: { leadId } })).toBe(1);
  });

  test("a request with no leadId still anonymizes the lead matched by the subscriber's email", async () => {
    const { leadId, requestId } = await seedFullRecord();
    await db.dataDeletionRequest.update({ where: { id: requestId }, data: { leadId: null } });
    await db.alertSubscriber.updateMany({ data: { leadId: null } });

    expect(await completeDeletionRequest(db, ACTOR, requestId, NOW)).toBe("completed");
    const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } });
    expect(lead).toMatchObject({ name: "Deleted lead", email: null, emailNormalized: null, phone: null });
    expect(await db.alertSubscriber.count()).toBe(0);
  });

  test("a request that only names a lead (no subscriber) anonymizes that lead", async () => {
    const result = await recordInquiry(db, input({ submissionToken: "dr-lead-only" }));
    const request = await db.dataDeletionRequest.create({
      data: { leadId: result.leadId, source: "email", requestedAt: NOW },
    });
    expect(await completeDeletionRequest(db, ACTOR, request.id, NOW)).toBe("completed");
    const lead = await db.lead.findUniqueOrThrow({ where: { id: result.leadId } });
    expect(lead).toMatchObject({ name: "Deleted lead", email: null, phone: null });
    expect((await db.inquiry.findFirstOrThrow({ where: { leadId: result.leadId } })).message).toBeNull();
  });

  test("an unknown id returns not_found and writes nothing", async () => {
    expect(await completeDeletionRequest(db, ACTOR, "missing", NOW)).toBe("not_found");
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("listDeletionRequests", () => {
  test("masks the contact, sorts open oldest first, and drops the contact once deleted", async () => {
    const { requestId } = await seedFullRecord();
    const other = await recordInquiry(db, input({ email: "bo@example.test", emailNormalized: "bo@example.test", phone: null, phoneNormalized: null, submissionToken: "dr-other" }));
    await db.dataDeletionRequest.create({ data: { leadId: other.leadId, source: "email", requestedAt: new Date("2026-12-01T00:00:00Z") } });

    let { open, completed } = await listDeletionRequests(db);
    expect(open).toHaveLength(2);
    expect(open[0].source).toBe("email");
    expect(open[0].contact).toBe("b***@example.test");
    expect(open[1].id).toBe(requestId);
    expect(open[1].contact).toBe("a***@example.test");
    expect(completed).toHaveLength(0);

    await completeDeletionRequest(db, ACTOR, requestId, NOW);
    ({ open, completed } = await listDeletionRequests(db));
    expect(open).toHaveLength(1);
    expect(completed).toHaveLength(1);
    expect(completed[0]).toMatchObject({ id: requestId, contact: null });
    expect(completed[0].completedAt).toEqual(NOW);
  });
});
