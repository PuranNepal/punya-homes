import { afterAll, beforeEach, describe, expect, test } from "vitest";
import type { InquiryType, LeadStatus } from "@/generated/prisma/client";
import { getDb } from "@/server/db/client";
import { LEAD_PAGE_SIZE, listLeads, parseLeadFilters, type LeadFilters } from "@/server/admin/leads";
import { recordInquiry, type InquiryRecordInput } from "@/server/leads/record-inquiry";

const db = getDb();

async function clean() {
  // Foreign-key order. DemoListing is never touched.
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

function listingFor(city: string): NonNullable<InquiryRecordInput["listing"]> {
  return {
    providerKey: "mock",
    listingId: "demo-0001",
    found: true,
    snapshot: { mlsId: "DEMO-0001", line1: "1 Demo St", city, postalCode: "37064", price: 500000 },
  };
}

type Seed = { name: string; email: string; phone?: string; kind?: "contact" | "showing"; city?: string };

async function seed(s: Seed): Promise<string> {
  seq += 1;
  const kind = s.kind ?? "contact";
  const phone = s.phone ?? null;
  const result = await recordInquiry(db, {
    kind,
    name: s.name,
    email: s.email,
    emailNormalized: s.email.toLowerCase(),
    phone,
    phoneNormalized: phone ? `+1${phone.replace(/\D/g, "")}` : null,
    message: "Hello",
    marketingConsent: false,
    listingId: s.city ? "demo-0001" : null,
    showing: kind === "showing" ? { preferredDate: "2026-12-30", preferredTime: "morning" } : undefined,
    submissionToken: `token-${seq}`,
    ipHash: null,
    listing: s.city ? listingFor(s.city) : null,
  });
  return result.leadId;
}

const run = (f: Partial<LeadFilters> = {}, now?: Date) => listLeads(db, { page: 1, ...f }, now);
const names = (r: { rows: { name: string }[] }) => r.rows.map((x) => x.name).sort();

describe("listLeads", () => {
  test("each filter alone narrows the list", async () => {
    const ada = await seed({ name: "Ada Fictional", email: "ada@example.test", phone: "(615) 555-0101", city: "Franklin" });
    await seed({ name: "Bo Imaginary", email: "bo@example.test", phone: "(615) 555-0202", kind: "showing", city: "Nashville" });
    await seed({ name: "Cy Pretend", email: "cy@example.test" });
    await db.lead.update({ where: { id: ada }, data: { status: "QUALIFIED" } });

    expect((await run()).total).toBe(3);
    expect(names(await run({ q: "imagin" }))).toEqual(["Bo Imaginary"]);
    expect(names(await run({ q: "CY@EXAMPLE" }))).toEqual(["Cy Pretend"]);
    expect(names(await run({ q: "555-0202" }))).toEqual(["Bo Imaginary"]);
    expect(names(await run({ q: "(615) 555-0101" }))).toEqual(["Ada Fictional"]);
    expect(names(await run({ status: "QUALIFIED" satisfies LeadStatus }))).toEqual(["Ada Fictional"]);
    expect(names(await run({ type: "CONTACT" satisfies InquiryType }))).toEqual(["Ada Fictional", "Cy Pretend"]);
    expect(names(await run({ type: "SHOWING_REQUEST" }))).toEqual(["Bo Imaginary"]);
    expect(names(await run({ city: "franklin" }))).toEqual(["Ada Fictional"]);
    expect(names(await run({ city: "nashville" }))).toEqual(["Bo Imaginary"]);
    expect(names(await run({ showing: "yes" }))).toEqual(["Bo Imaginary"]);
    expect(names(await run({ showing: "no" }))).toEqual(["Ada Fictional", "Cy Pretend"]);
  });

  test("row fields are summarised", async () => {
    await seed({ name: "Bo Imaginary", email: "bo@example.test", kind: "showing", city: "Nashville" });
    const [row] = (await run()).rows;
    expect(row).toMatchObject({
      name: "Bo Imaginary",
      email: "bo@example.test",
      status: "SHOWING_REQUESTED",
      inquiryCount: 1,
      latestType: "SHOWING_REQUEST",
      hasShowing: true,
      city: "Nashville",
    });
  });

  test("date range uses America/Chicago calendar days, inclusive", async () => {
    const a = await seed({ name: "Early", email: "early@example.test" });
    const b = await seed({ name: "Late", email: "late@example.test" });
    // 2026-07-04 04:59Z is still 07-03 in Chicago (CDT); 05:00Z is the first instant of 07-04.
    await db.lead.update({ where: { id: a }, data: { createdAt: new Date("2026-07-04T04:59:59Z") } });
    await db.lead.update({ where: { id: b }, data: { createdAt: new Date("2026-07-05T04:59:59Z") } });
    expect(names(await run({ from: "2026-07-04", to: "2026-07-04" }))).toEqual(["Late"]);
    expect(names(await run({ from: "2026-07-03", to: "2026-07-03" }))).toEqual(["Early"]);
    expect(names(await run({ from: "2026-07-03", to: "2026-07-04" }))).toEqual(["Early", "Late"]);
    expect(names(await run({ from: "2026-07-05" }))).toEqual([]);
    expect(names(await run({ to: "2026-07-03" }))).toEqual(["Early"]);
  });

  test("followUp=due matches open tasks due today or earlier, never undated, done or future ones", async () => {
    const now = new Date("2026-12-27T18:00:00Z");
    const due = await seed({ name: "Due", email: "due@example.test" });
    const past = await seed({ name: "Past", email: "past@example.test" });
    const future = await seed({ name: "Future", email: "future@example.test" });
    const done = await seed({ name: "Done", email: "done@example.test" });
    const undated = await seed({ name: "Undated", email: "undated@example.test" });
    const mk = (leadId: string, dueDate: string | null, completedAt: Date | null = null) =>
      db.followUpTask.create({ data: { leadId, title: "Call", dueDate, completedAt, createdBy: "admin@example.test" } });
    await mk(due, "2026-12-27");
    await mk(past, "2026-12-01");
    await mk(future, "2026-12-28");
    await mk(done, "2026-12-01", new Date("2026-12-02T00:00:00Z"));
    await mk(undated, null);
    expect(names(await run({ followUp: "due" }, now))).toEqual(["Due", "Past"]);
    expect((await run({}, now)).total).toBe(5);
  });

  test("30 leads paginate 25 + 5, newest first, and page=999 returns the last page", async () => {
    for (let i = 0; i < 30; i += 1) {
      const id = await seed({ name: `Lead ${String(i).padStart(2, "0")}`, email: `lead${i}@example.test` });
      await db.lead.update({ where: { id }, data: { createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)) } });
    }
    const p1 = await run();
    expect(p1).toMatchObject({ total: 30, page: 1, pageCount: 2 });
    expect(p1.rows).toHaveLength(LEAD_PAGE_SIZE);
    expect(p1.rows[0].name).toBe("Lead 29");
    const last = await listLeads(db, parseLeadFilters({ page: "999" }));
    expect(last.page).toBe(2);
    expect(last.rows).toHaveLength(5);
    expect(last.rows[4].name).toBe("Lead 00");
  });

  test("an empty result has one page and no rows", async () => {
    expect(await run({ q: "nobody" })).toEqual({ rows: [], total: 0, page: 1, pageCount: 1 });
  });

  test("junk query parameters drop their filter instead of failing", async () => {
    await seed({ name: "Ada Fictional", email: "ada@example.test" });
    const f = parseLeadFilters({ status: "FOO", page: "-1", from: "2026-13-40", q: "x".repeat(500), city: "nowhere" });
    expect((await listLeads(db, f)).total).toBe(1);
  });

  test("control characters, NUL and out-of-range dates do not fail the query", async () => {
    await seed({ name: "Ada Fictional", email: "ada@example.test" });
    const f = parseLeadFilters({ q: "a\u0000b", to: "9999-12-31", from: "0000-01-01" });
    expect((await listLeads(db, f)).total).toBe(0);
    expect((await listLeads(db, parseLeadFilters({ q: "\u0000", to: "9999-12-31" }))).total).toBe(1);
  });
});
