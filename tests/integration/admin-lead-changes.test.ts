import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { getDb } from "@/server/db/client";
import { getLeadDetail } from "@/server/admin/leads";
import { addFollowUpTask, addLeadNote, completeFollowUpTask, setLeadStatus } from "@/server/admin/lead-changes";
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
  await db.savedSearch.deleteMany();
  await db.alertSubscriber.deleteMany();
  await db.lead.deleteMany();
}

beforeEach(clean);
afterAll(async () => {
  await clean();
  await db.$disconnect();
});

let seq = 0;
async function seedLead(email = "ada@example.test"): Promise<string> {
  seq += 1;
  const result = await recordInquiry(db, {
    kind: "contact",
    name: "Ada Fictional",
    email,
    emailNormalized: email.toLowerCase(),
    phone: null,
    phoneNormalized: null,
    message: "Hello",
    marketingConsent: false,
    listingId: null,
    submissionToken: `lead-changes-${seq}`,
    ipHash: null,
    listing: null,
  });
  return result.leadId;
}

describe("setLeadStatus", () => {
  test("changes the status once, with one activity and one audit row", async () => {
    const id = await seedLead();
    expect(await setLeadStatus(db, ACTOR, id, "CONTACTED", NOW)).toBe(true);
    expect((await db.lead.findUniqueOrThrow({ where: { id } })).status).toBe("CONTACTED");
    const acts = await db.activity.findMany({ where: { leadId: id, kind: "status_change" } });
    expect(acts).toHaveLength(1);
    expect(acts[0]).toMatchObject({ summary: "Status changed from New to Contacted", actor: ACTOR });
    const audits = await db.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ action: "lead.status_changed", targetType: "Lead", targetId: id, actor: ACTOR });

    expect(await setLeadStatus(db, ACTOR, id, "CONTACTED", NOW)).toBe(false);
    expect(await db.activity.count({ where: { kind: "status_change" } })).toBe(1);
    expect(await db.auditLog.count()).toBe(1);
  });

  test("returns false for an unknown lead", async () => {
    expect(await setLeadStatus(db, ACTOR, "missing", "CONTACTED", NOW)).toBe(false);
    expect(await db.auditLog.count()).toBe(0);
  });
});

describe("addLeadNote", () => {
  test("rejects a blank note and a 2001-character note", async () => {
    const id = await seedLead();
    expect(await addLeadNote(db, ACTOR, id, "   ", NOW)).toEqual({ ok: false, error: "Please write a note." });
    expect(await addLeadNote(db, ACTOR, id, "x".repeat(2001), NOW)).toEqual({
      ok: false,
      error: "Notes can be up to 2000 characters.",
    });
    expect(await db.activity.count({ where: { kind: "note" } })).toBe(0);
  });

  test("stores a trimmed note with the actor", async () => {
    const id = await seedLead();
    expect(await addLeadNote(db, ACTOR, id, "  Called, left voicemail.  ", NOW)).toEqual({ ok: true });
    const [note] = await db.activity.findMany({ where: { leadId: id, kind: "note" } });
    expect(note).toMatchObject({ summary: "Called, left voicemail.", actor: ACTOR });
  });

  test("accepts exactly 2000 characters", async () => {
    const id = await seedLead();
    expect(await addLeadNote(db, ACTOR, id, "x".repeat(2000), NOW)).toEqual({ ok: true });
  });

  test("an unknown lead is an error and writes nothing", async () => {
    expect((await addLeadNote(db, ACTOR, "missing", "Hi", NOW)).ok).toBe(false);
    expect(await db.activity.count()).toBe(0);
  });
});

describe("follow-up tasks", () => {
  test("rejects an impossible date, a blank title and an over-long title", async () => {
    const id = await seedLead();
    expect((await addFollowUpTask(db, ACTOR, id, { title: "Call", dueDate: "2026-02-30" }, NOW)).ok).toBe(false);
    expect((await addFollowUpTask(db, ACTOR, id, { title: "  " }, NOW)).ok).toBe(false);
    expect((await addFollowUpTask(db, ACTOR, id, { title: "x".repeat(201) }, NOW)).ok).toBe(false);
    expect(await db.followUpTask.count()).toBe(0);
  });

  test("stores a task with and without a due date, and logs an activity", async () => {
    const id = await seedLead();
    expect(await addFollowUpTask(db, ACTOR, id, { title: " Call Ada ", dueDate: "2026-12-30" }, NOW)).toEqual({ ok: true });
    expect(await addFollowUpTask(db, ACTOR, id, { title: "Email", dueDate: "" }, NOW)).toEqual({ ok: true });
    const tasks = await db.followUpTask.findMany({ where: { leadId: id }, orderBy: { createdAt: "asc" } });
    expect(tasks.map((t) => [t.title, t.dueDate, t.createdBy])).toEqual([
      ["Call Ada", "2026-12-30", ACTOR],
      ["Email", null, ACTOR],
    ]);
    expect(await db.activity.count({ where: { leadId: id, kind: "task_added" } })).toBe(2);
  });

  test("completing twice sets completedAt once", async () => {
    const id = await seedLead();
    await addFollowUpTask(db, ACTOR, id, { title: "Call" }, NOW);
    const task = await db.followUpTask.findFirstOrThrow({ where: { leadId: id } });
    expect(await completeFollowUpTask(db, ACTOR, task.id, NOW)).toBe(true);
    const first = (await db.followUpTask.findUniqueOrThrow({ where: { id: task.id } })).completedAt;
    expect(first).toEqual(NOW);
    expect(await completeFollowUpTask(db, ACTOR, task.id, new Date("2026-12-28T00:00:00Z"))).toBe(false);
    expect((await db.followUpTask.findUniqueOrThrow({ where: { id: task.id } })).completedAt).toEqual(first);
    expect(await db.activity.count({ where: { leadId: id, kind: "task_done" } })).toBe(1);
  });

  test("an unknown task id returns false", async () => {
    expect(await completeFollowUpTask(db, ACTOR, "missing", NOW)).toBe(false);
  });
});

describe("getLeadDetail", () => {
  test("is null for an unknown lead", async () => {
    expect(await getLeadDetail(db, "missing")).toBeNull();
  });

  test("includes a saved search linked only by emailNormalized, and skips deleted ones", async () => {
    const id = await seedLead("ada@example.test");
    const sub = await db.alertSubscriber.create({
      data: { emailNormalized: "ada@example.test", email: "Ada@example.test", name: "Ada", leadId: null },
    });
    await db.savedSearch.createMany({
      data: [
        { subscriberId: sub.id, name: "Franklin homes", query: "city=franklin", frequency: "DAILY", confirmedAt: NOW },
        { subscriberId: sub.id, name: "Old", query: "city=x", frequency: "WEEKLY", deletedAt: NOW },
      ],
    });
    const detail = await getLeadDetail(db, id);
    expect(detail?.savedSearches).toEqual([
      { name: "Franklin homes", frequency: "DAILY", confirmed: true, paused: false },
    ]);
  });

  test("returns contact fields, inquiries, consents, activities and tasks in order", async () => {
    const id = await seedLead();
    await addLeadNote(db, ACTOR, id, "First", new Date("2026-12-27T10:00:00Z"));
    await db.activity.updateMany({ where: { kind: "note" }, data: { createdAt: new Date("2026-12-27T10:00:00Z") } });
    await addLeadNote(db, ACTOR, id, "Second", new Date("2026-12-27T11:00:00Z"));
    await db.activity.updateMany({ where: { summary: "Second" }, data: { createdAt: new Date("2026-12-27T11:00:00Z") } });
    await db.followUpTask.createMany({
      data: [
        { leadId: id, title: "Done", dueDate: "2026-12-01", completedAt: NOW, createdBy: ACTOR },
        { leadId: id, title: "Later", dueDate: "2026-12-31", createdBy: ACTOR },
        { leadId: id, title: "Sooner", dueDate: "2026-12-28", createdBy: ACTOR },
        { leadId: id, title: "Undated", dueDate: null, createdBy: ACTOR },
      ],
    });
    const detail = await getLeadDetail(db, id);
    expect(detail).toMatchObject({ id, name: "Ada Fictional", email: "ada@example.test", status: "NEW" });
    expect(detail?.inquiries).toHaveLength(1);
    expect(detail?.inquiries[0]).toMatchObject({ type: "CONTACT", message: "Hello", showing: null });
    const notes = detail?.activities.filter((a) => a.kind === "note").map((a) => a.summary);
    expect(notes).toEqual(["Second", "First"]);
    expect(detail?.tasks.map((t) => t.title)).toEqual(["Sooner", "Later", "Undated", "Done"]);
  });
});

describe("anonymized leads", () => {
  const MSG = "This person's information was deleted. Notes and tasks can't be added.";

  test("notes and tasks are rejected and nothing is written", async () => {
    const id = await seedLead();
    await db.activity.create({ data: { leadId: id, kind: "deleted", summary: "Personal information deleted on request", actor: ACTOR } });
    const before = await db.activity.count({ where: { leadId: id } });
    expect(await addLeadNote(db, ACTOR, id, "Hello", NOW)).toEqual({ ok: false, error: MSG });
    expect(await addFollowUpTask(db, ACTOR, id, { title: "Call" }, NOW)).toEqual({ ok: false, error: MSG });
    expect(await db.activity.count({ where: { leadId: id } })).toBe(before);
    expect(await db.followUpTask.count({ where: { leadId: id } })).toBe(0);
  });
});
