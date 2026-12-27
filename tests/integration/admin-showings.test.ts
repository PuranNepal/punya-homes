import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/server/db/client";
import { getLeadDetail } from "@/server/admin/leads";
import { addShowingNote, getShowingDetail, listShowings, setShowingStatus } from "@/server/admin/showings";
import { recordInquiry } from "@/server/leads/record-inquiry";

const db = getDb();
const ACTOR = "admin@example.test";
const NOW = new Date("2026-12-27T18:00:00Z");

async function clean() {
  // Foreign-key order. DemoListing is never touched.
  await db.auditLog.deleteMany();
  await db.outboxEvent.deleteMany();
  await db.consentRecord.deleteMany();
  await db.activity.deleteMany();
  await db.followUpTask.deleteMany();
  await db.showingRequest.deleteMany();
  await db.inquiry.deleteMany();
  await db.lead.deleteMany();
}

beforeEach(clean);
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

let seq = 0;
async function seedShowing(
  date: string,
  time = "morning",
  opts: { name?: string; withListing?: boolean } = {},
): Promise<{ leadId: string; showingId: string }> {
  seq += 1;
  const email = `buyer${seq}@example.test`;
  const withListing = opts.withListing ?? true;
  const result = await recordInquiry(db, {
    kind: "showing",
    name: opts.name ?? `Buyer ${seq} Fictional`,
    email,
    emailNormalized: email,
    phone: null,
    phoneNormalized: null,
    message: "Can we see it?",
    marketingConsent: false,
    listingId: withListing ? "demo-0001" : null,
    showing: { preferredDate: date, preferredTime: time },
    submissionToken: `showings-${seq}`,
    ipHash: null,
    listing: withListing
      ? {
          providerKey: "mock",
          found: true,
          listingId: "demo-0001",
          snapshot: { mlsId: "DEMO-0001", line1: "1 Main St", city: "Franklin", postalCode: "37064", price: 500000 },
        }
      : null,
  });
  const showing = await db.showingRequest.findFirstOrThrow({ where: { inquiry: { leadId: result.leadId } } });
  return { leadId: result.leadId, showingId: showing.id };
}

describe("listShowings", () => {
  test("sorts by preferred date, then by when it was requested", async () => {
    const late = await seedShowing("2027-02-01");
    const early = await seedShowing("2027-01-06", "14:30");
    const tie = await seedShowing("2027-01-06", "evening");
    const { rows } = await listShowings(db, { page: 1 });
    expect(rows.map((r) => r.id)).toEqual([early.showingId, tie.showingId, late.showingId]);
    expect(rows[0]).toMatchObject({
      leadId: early.leadId,
      preferredDate: "2027-01-06",
      preferredTime: "14:30",
      status: "REQUESTED",
      listingId: "demo-0001",
      address: "1 Main St, Franklin",
    });
  });

  test("a showing without a listing has no listing id or address", async () => {
    await seedShowing("2027-01-06", "morning", { withListing: false });
    const { rows } = await listShowings(db, { page: 1 });
    expect(rows[0]).toMatchObject({ listingId: null, address: null });
  });

  test("filters by status", async () => {
    const a = await seedShowing("2027-01-06");
    await seedShowing("2027-01-07");
    await setShowingStatus(db, ACTOR, a.showingId, "SCHEDULED", NOW);
    const { rows, total } = await listShowings(db, { status: "SCHEDULED", page: 1 });
    expect(total).toBe(1);
    expect(rows.map((r) => r.id)).toEqual([a.showingId]);
  });

  test("clamps a page past the end", async () => {
    await seedShowing("2027-01-06");
    const result = await listShowings(db, { page: 999 });
    expect(result.page).toBe(1);
    expect(result.rows).toHaveLength(1);
  });
});

describe("setShowingStatus", () => {
  test("changes the status once, with the exact summary and an audit row", async () => {
    const { leadId, showingId } = await seedShowing("2027-01-06");
    expect(await setShowingStatus(db, ACTOR, showingId, "SCHEDULED", NOW)).toBe(true);
    expect((await db.showingRequest.findUniqueOrThrow({ where: { id: showingId } })).status).toBe("SCHEDULED");
    const acts = await db.activity.findMany({ where: { showingRequestId: showingId, kind: "showing_status" } });
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({
      leadId,
      summary: "Showing status changed from Requested to Scheduled",
      actor: ACTOR,
    });
    const audits = await db.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actor: ACTOR,
      action: "showing.status_changed",
      targetType: "ShowingRequest",
      targetId: showingId,
      detail: { from: "REQUESTED", to: "SCHEDULED" },
    });
  });

  test("the same status is a no-op", async () => {
    const { showingId } = await seedShowing("2027-01-06");
    expect(await setShowingStatus(db, ACTOR, showingId, "REQUESTED", NOW)).toBe(false);
    expect(await db.auditLog.count()).toBe(0);
    expect(await db.activity.count({ where: { kind: "showing_status" } })).toBe(0);
  });

  test("an unknown showing is a no-op", async () => {
    expect(await setShowingStatus(db, ACTOR, "nope", "SCHEDULED", NOW)).toBe(false);
  });
});

describe("addShowingNote", () => {
  test("shows in the showing detail and on the lead's timeline", async () => {
    const { leadId, showingId } = await seedShowing("2027-01-06");
    expect(await addShowingNote(db, ACTOR, showingId, "  Left a voicemail  ", NOW)).toEqual({ ok: true });
    const detail = await getShowingDetail(db, showingId);
    expect(detail?.notes).toHaveLength(1);
    expect(detail?.notes[0]).toMatchObject({ summary: "Left a voicemail", actor: ACTOR });
    expect(detail?.message).toBe("Can we see it?");
    expect(detail?.leadName).toContain("Fictional");
    const lead = await getLeadDetail(db, leadId);
    expect(lead?.activities.some((a) => a.kind === "showing_note" && a.summary === "Left a voicemail")).toBe(true);
  });

  test("lists notes newest first and leaves status activities out", async () => {
    const { showingId } = await seedShowing("2027-01-06");
    await addShowingNote(db, ACTOR, showingId, "first", new Date("2026-12-27T18:00:00Z"));
    await addShowingNote(db, ACTOR, showingId, "second", new Date("2026-12-27T19:00:00Z"));
    await setShowingStatus(db, ACTOR, showingId, "CONTACTED", NOW);
    const detail = await getShowingDetail(db, showingId);
    expect(detail?.notes.map((n) => n.summary)).toEqual(["second", "first"]);
  });

  test("rejects blank and over-long notes with the lead-note messages", async () => {
    const { showingId } = await seedShowing("2027-01-06");
    expect(await addShowingNote(db, ACTOR, showingId, "   ", NOW)).toEqual({ ok: false, error: "Please write a note." });
    expect(await addShowingNote(db, ACTOR, showingId, "x".repeat(2001), NOW)).toEqual({
      ok: false,
      error: "Notes can be up to 2000 characters.",
    });
    expect(await db.activity.count({ where: { kind: "showing_note" } })).toBe(0);
  });

  test("a missing showing is reported", async () => {
    expect(await addShowingNote(db, ACTOR, "nope", "hello", NOW)).toEqual({
      ok: false,
      error: "That showing request no longer exists.",
    });
  });
});

describe("getShowingDetail", () => {
  test("returns null for an unknown id", async () => {
    expect(await getShowingDetail(db, "nope")).toBeNull();
  });
});

describe("addShowingNote on an anonymized lead", () => {
  test("is rejected and writes nothing", async () => {
    const { leadId, showingId } = await seedShowing("2027-01-06");
    await db.activity.create({ data: { leadId, kind: "deleted", summary: "Personal information deleted on request", actor: "a@example.test" } });
    const before = await db.activity.count({ where: { leadId } });
    const result = await addShowingNote(db, "a@example.test", showingId, "Hello", new Date("2026-12-27T18:00:00Z"));
    expect(result).toEqual({ ok: false, error: "This person's information was deleted. Notes and tasks can't be added." });
    expect(await db.activity.count({ where: { leadId } })).toBe(before);
    expect((await getShowingDetail(db, showingId))?.leadDeleted).toBe(true);
  });
});
