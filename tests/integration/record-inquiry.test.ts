import { afterAll, beforeEach, describe, expect, test } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { validateInquiry } from "@/domain/inquiry";
import { getDb } from "@/server/db/client";
import { recordInquiry, type InquiryRecordInput } from "@/server/leads/record-inquiry";
import { submissionKey } from "@/server/leads/submission-key";

const db = getDb();

beforeEach(async () => {
  // Order matters for FKs. DemoListing is never touched.
  await db.outboxEvent.deleteMany();
  await db.consentRecord.deleteMany();
  await db.activity.deleteMany();
  await db.showingRequest.deleteMany();
  await db.inquiry.deleteMany();
  await db.followUpTask.deleteMany();
  await db.lead.deleteMany();
});

afterAll(async () => {
  await db.$disconnect();
});

const listing: NonNullable<InquiryRecordInput["listing"]> = {
  providerKey: "mock",
  listingId: "demo-0001",
  found: true,
  snapshot: { mlsId: "DEMO-0001", line1: "1 Main St", city: "Austin", postalCode: "78701", price: 500000 },
};

function showingInput(overrides: Partial<InquiryRecordInput> = {}): InquiryRecordInput {
  return {
    kind: "showing",
    name: "Ada Buyer",
    email: "Ada@Example.com",
    emailNormalized: "ada@example.com",
    phone: "(512) 555-0142",
    phoneNormalized: "+15125550142",
    message: null,
    marketingConsent: true,
    listingId: "demo-0001",
    showing: { preferredDate: "2026-11-28", preferredTime: "afternoon" },
    submissionToken: "token-1",
    ipHash: null,
    listing,
    ...overrides,
  };
}

async function counts() {
  return {
    leads: await db.lead.count(),
    inquiries: await db.inquiry.count(),
    showings: await db.showingRequest.count(),
    activities: await db.activity.count(),
    consents: await db.consentRecord.count(),
    outbox: await db.outboxEvent.count(),
  };
}

describe("recordInquiry", () => {
  test("a showing request writes every row", async () => {
    const result = await recordInquiry(db, showingInput());
    expect(result.duplicate).toBe(false);
    expect(await counts()).toEqual({ leads: 1, inquiries: 1, showings: 1, activities: 1, consents: 2, outbox: 3 });
    const lead = await db.lead.findUniqueOrThrow({ where: { id: result.leadId } });
    expect(lead.status).toBe("SHOWING_REQUESTED");
    const showing = await db.showingRequest.findFirstOrThrow();
    expect(showing.status).toBe("REQUESTED");
    const activity = await db.activity.findFirstOrThrow();
    expect(activity.summary).toBe("Showing request: DEMO-0001 on 2026-11-28 (afternoon)");
    const consents = await db.consentRecord.findMany({ orderBy: { kind: "asc" } });
    expect(consents.map((c) => [c.kind, c.granted, c.textVersion])).toEqual([
      ["contact_request", true, "contact-notice-v1"],
      ["marketing_email", true, "marketing-email-v1"],
    ]);
    const outbox = await db.outboxEvent.findMany();
    expect(outbox.map((o) => o.type).sort()).toEqual([
      "crm.sync_inquiry",
      "email.agent_notification",
      "email.visitor_confirmation",
    ]);
    expect(outbox.every((o) => JSON.stringify(o.payload) === JSON.stringify({ inquiryId: result.inquiryId }))).toBe(true);
  });

  test("the same token twice is a duplicate and writes nothing", async () => {
    const first = await recordInquiry(db, showingInput());
    const before = await counts();
    const second = await recordInquiry(db, showingInput());
    expect(second).toEqual({ inquiryId: first.inquiryId, leadId: first.leadId, duplicate: true });
    expect(await counts()).toEqual(before);
  });

  test("concurrent submissions with one token produce a single inquiry", async () => {
    const results = await Promise.all([recordInquiry(db, showingInput()), recordInquiry(db, showingInput())]);
    expect(results.filter((r) => r.duplicate)).toHaveLength(1);
    expect((await counts()).inquiries).toBe(1);
  });

  test("same email in different case and spacing reuses the lead and never overwrites a phone", async () => {
    // Both inputs go through the real validator, so normalization and its wiring are exercised end to end.
    const validate = (form: Record<string, string>) => {
      const result = validateInquiry(form, new Date("2026-11-21T12:00:00Z"));
      if (!result.ok) throw new Error(`validation failed: ${JSON.stringify(result.errors)}`);
      return result.value;
    };
    const first = validate({
      kind: "question",
      name: "Ada Buyer",
      email: "ada@example.com",
      phone: "(512) 555-0142",
      message: "First",
    });
    const second = validate({
      kind: "question",
      name: "Ada B.",
      email: "  Ada@Example.COM ",
      phone: "(512) 555-9999",
      message: "Second",
    });
    expect(second.emailNormalized).toBe(first.emailNormalized);

    const a = await recordInquiry(db, { ...first, submissionToken: "token-1", ipHash: null, listing: null });
    const b = await recordInquiry(db, { ...second, submissionToken: "token-2", ipHash: null, listing: null });
    expect(b.leadId).toBe(a.leadId);
    const c = await counts();
    expect(c.leads).toBe(1);
    expect(c.inquiries).toBe(2);
    const lead = await db.lead.findUniqueOrThrow({ where: { id: a.leadId } });
    expect(lead.phoneNormalized).toBe("+15125550142");
    expect(lead.name).toBe("Ada Buyer");
  });

  test("fills in a missing phone on a matched lead", async () => {
    const a = await recordInquiry(
      db,
      showingInput({ kind: "contact", showing: undefined, message: "Hi", phone: null, phoneNormalized: null }),
    );
    await recordInquiry(db, showingInput({ kind: "contact", showing: undefined, message: "Hi", submissionToken: "token-2" }));
    const lead = await db.lead.findUniqueOrThrow({ where: { id: a.leadId } });
    expect(lead.phoneNormalized).toBe("+15125550142");
    expect(lead.phone).toBe("(512) 555-0142");
  });

  test("phone-only inquiry matches by phone and sends no visitor confirmation", async () => {
    const input = showingInput({
      kind: "contact",
      showing: undefined,
      message: "Hi",
      email: null,
      emailNormalized: null,
      listingId: null,
      listing: null,
    });
    await recordInquiry(db, input);
    await recordInquiry(db, { ...input, submissionToken: "token-2" });
    expect(await db.lead.count()).toBe(1);
    const types = (await db.outboxEvent.findMany()).map((o) => o.type);
    expect(types).not.toContain("email.visitor_confirmation");
    expect(types).toHaveLength(4);
  });

  test("a CONTACTED lead stays CONTACTED after a showing request", async () => {
    const lead = await db.lead.create({
      data: { name: "Ada Buyer", email: "ada@example.com", emailNormalized: "ada@example.com", source: "website", status: "CONTACTED" },
    });
    const result = await recordInquiry(db, showingInput());
    expect(result.leadId).toBe(lead.id);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).status).toBe("CONTACTED");
  });

  test("a listing that was not found is stored with a null snapshot", async () => {
    const result = await recordInquiry(
      db,
      showingInput({ listing: { providerKey: "mock", listingId: "demo-9999", found: false, snapshot: null } }),
    );
    const inquiry = await db.inquiry.findUniqueOrThrow({ where: { id: result.inquiryId } });
    expect(inquiry.listingFound).toBe(false);
    expect(inquiry.listingSnapshot).toBeNull();
  });

  test("a failure mid-transaction leaves no rows behind", async () => {
    // Fail inside the interactive transaction by handing the callback a tx whose activity.create throws.
    const failing = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop !== "$transaction") return Reflect.get(target, prop, receiver);
        return (fn: (tx: unknown) => Promise<unknown>, options?: object) =>
          target.$transaction(
            (tx) =>
              fn(
                new Proxy(tx, {
                  get(t, p, r) {
                    if (p === "activity") {
                      return {
                        ...Reflect.get(t, p, r),
                        create: () => Promise.reject(new Error("boom")),
                      };
                    }
                    return Reflect.get(t, p, r);
                  },
                }),
              ),
            options,
          );
      },
    }) as PrismaClient;
    await expect(recordInquiry(failing, showingInput())).rejects.toThrow("boom");
    expect(await counts()).toEqual({ leads: 0, inquiries: 0, showings: 0, activities: 0, consents: 0, outbox: 0 });
  });
});

describe("content-bound idempotency key", () => {
  const nonce = "reused-page-nonce";
  const keyed = (overrides: Partial<InquiryRecordInput>) => {
    const input = showingInput(overrides);
    return { ...input, submissionToken: submissionKey(nonce, input) };
  };

  test("same nonce, same content is a duplicate", async () => {
    const first = await recordInquiry(db, keyed({}));
    const second = await recordInquiry(db, keyed({}));
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect((await counts()).inquiries).toBe(1);
  });

  test("same nonce, different content is stored as a second inquiry", async () => {
    await recordInquiry(db, keyed({}));
    const question = await recordInquiry(db, keyed({ kind: "question", showing: undefined, message: "Is there a yard?" }));
    expect(question.duplicate).toBe(false);
    expect((await counts()).inquiries).toBe(2);
  });
});

describe("lead dedupe: email, then phone", () => {
  const contactInput = (overrides: Partial<InquiryRecordInput>) =>
    showingInput({ kind: "contact", showing: undefined, message: "Hi", listingId: null, listing: null, ...overrides });

  test("a phone-only lead who later adds an email stays one lead, with the email filled", async () => {
    const a = await recordInquiry(db, contactInput({ email: null, emailNormalized: null }));
    const b = await recordInquiry(db, contactInput({ submissionToken: "token-2" }));
    expect(b.leadId).toBe(a.leadId);
    expect(await db.lead.count()).toBe(1);
    const lead = await db.lead.findUniqueOrThrow({ where: { id: a.leadId } });
    expect(lead.emailNormalized).toBe("ada@example.com");
    expect(lead.email).toBe("Ada@Example.com");
  });

  test("an email match wins over a phone match, and the phone lead's email is never overwritten", async () => {
    const byPhone = await recordInquiry(db, contactInput({ email: null, emailNormalized: null }));
    const byEmail = await recordInquiry(
      db,
      contactInput({ phone: null, phoneNormalized: null, submissionToken: "token-2" }),
    );
    expect(byEmail.leadId).not.toBe(byPhone.leadId);
    const third = await recordInquiry(db, contactInput({ submissionToken: "token-3" }));
    expect(third.leadId).toBe(byEmail.leadId);
    expect((await db.lead.findUniqueOrThrow({ where: { id: byPhone.leadId } })).emailNormalized).toBeNull();
  });

  test("a phone match that already has a different email is a different person: new lead, nothing overwritten", async () => {
    // Merging would send this visitor's confirmation to the other person's address and lose their email.
    const a = await recordInquiry(db, contactInput({ email: "first@example.com", emailNormalized: "first@example.com" }));
    const b = await recordInquiry(db, contactInput({ submissionToken: "token-2" }));
    expect(b.leadId).not.toBe(a.leadId);
    expect((await db.lead.findUniqueOrThrow({ where: { id: a.leadId } })).emailNormalized).toBe("first@example.com");
    expect((await db.lead.findUniqueOrThrow({ where: { id: b.leadId } })).emailNormalized).toBe("ada@example.com");
  });

  test("a phone-only inquiry still matches a phone lead that has an email", async () => {
    const a = await recordInquiry(db, contactInput({}));
    const b = await recordInquiry(db, contactInput({ email: null, emailNormalized: null, submissionToken: "token-2" }));
    expect(b.leadId).toBe(a.leadId);
  });
});

describe("saved homes sent to Punya", () => {
  test("stores a SAVED_HOMES inquiry with server snapshots and an activity", async () => {
    const snap = (n: number) => ({ mlsId: `DEMO-000${n}`, line1: `${n} Main St`, city: "Franklin", postalCode: "37064", price: 400000 + n });
    const result = await recordInquiry(db, {
      ...showingInput({ submissionToken: "saved-1" }),
      kind: "saved_homes",
      listingId: null,
      showing: undefined,
      listing: null,
      savedListingIds: ["demo-0001", "demo-0002", "demo-0003"],
      savedListings: [
        { listingId: "demo-0001", found: true, snapshot: snap(1) },
        { listingId: "demo-0002", found: true, snapshot: snap(2) },
        { listingId: "demo-0003", found: false, snapshot: null },
      ],
    });
    const inquiry = await db.inquiry.findUniqueOrThrow({ where: { id: result.inquiryId } });
    expect(inquiry.type).toBe("SAVED_HOMES");
    expect(inquiry.savedListings).toHaveLength(3);
    const activity = await db.activity.findFirstOrThrow({ where: { leadId: result.leadId } });
    expect(activity.summary).toBe("Saved homes sent: 3 homes");
  });
});
