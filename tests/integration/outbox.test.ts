import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { validateInquiry } from "@/domain/inquiry";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { getDb } from "@/server/db/client";
import { LocalCrmProvider } from "@/server/crm/local-crm";
import type { EmailMessage, EmailProvider } from "@/server/email/email-provider";
import { processOutbox } from "@/server/leads/outbox";
import { recordInquiry } from "@/server/leads/record-inquiry";

const db = getDb();

beforeEach(async () => {
  await db.outboxEvent.deleteMany();
  await db.consentRecord.deleteMany();
  await db.activity.deleteMany();
  await db.showingRequest.deleteMany();
  await db.inquiry.deleteMany();
  await db.lead.deleteMany();
});

afterAll(async () => {
  await db.$disconnect();
});

async function seedInquiry() {
  const v = validateInquiry(
    {
      kind: "contact",
      name: "Jordan Lee",
      email: "jordan@example.com",
      phone: "",
      message: "Hello there",
      marketingConsent: false,
    } as never,
    new Date("2026-11-21T12:00:00Z"),
  );
  if (!v.ok) throw new Error(JSON.stringify(v.errors));
  await recordInquiry(db, { ...v.value, submissionToken: `t-${Math.random()}`, ipHash: null, listing: null });
}

function fakeEmail(failures = 0) {
  const sent: EmailMessage[] = [];
  let remaining = failures;
  const provider: EmailProvider = {
    key: "fake",
    async send(msg) {
      if (remaining > 0) {
        remaining--;
        throw new Error("boom");
      }
      sent.push(msg);
    },
  };
  return { provider, sent };
}

const base = { crm: new LocalCrmProvider(), settings: SITE_DEFAULTS };

describe("processOutbox", () => {
  test("sends both emails and marks all events DONE", async () => {
    await seedInquiry();
    const { provider, sent } = fakeEmail();
    const r = await processOutbox({ db, email: provider, agentEmail: "agent@example.com", ...base });
    expect(r).toEqual({ done: 3, retried: 0, failed: 0 });
    expect(sent).toHaveLength(2);
    expect(sent.map((m) => m.to).sort()).toEqual(["agent@example.com", "jordan@example.com"]);
    const events = await db.outboxEvent.findMany();
    expect(events.every((e) => e.status === "DONE")).toBe(true);
  });

  test("a single failure retries later and then succeeds", async () => {
    await seedInquiry();
    const { provider, sent } = fakeEmail(1);
    const now = new Date();
    const r = await processOutbox({ db, email: provider, agentEmail: "agent@example.com", now, ...base });
    expect(r.retried).toBe(1);
    const pending = await db.outboxEvent.findMany({ where: { status: "PENDING" } });
    expect(pending).toHaveLength(1);
    expect(pending[0]!.attempts).toBe(1);
    expect(pending[0]!.lastError).toBe("boom");
    expect(pending[0]!.nextAttemptAt.getTime()).toBeGreaterThan(now.getTime());
    const later = new Date(now.getTime() + 10 * 60_000);
    const r2 = await processOutbox({ db, email: provider, agentEmail: "agent@example.com", now: later, ...base });
    expect(r2.done).toBe(1);
    expect(sent).toHaveLength(2);
    expect(await db.outboxEvent.count({ where: { status: "DONE" } })).toBe(3);
  });

  test("five failures mark the event FAILED", async () => {
    await seedInquiry();
    await db.outboxEvent.deleteMany({ where: { type: { not: "email.agent_notification" } } });
    const { provider } = fakeEmail(99);
    let now = new Date();
    let last = { done: 0, retried: 0, failed: 0 };
    for (let i = 0; i < 5; i++) {
      last = await processOutbox({ db, email: provider, agentEmail: "agent@example.com", now, ...base });
      now = new Date(now.getTime() + 60 * 60_000);
    }
    expect(last.failed).toBe(1);
    const ev = await db.outboxEvent.findFirstOrThrow();
    expect(ev.status).toBe("FAILED");
    expect(ev.attempts).toBe(5);
  });

  test("no agent email skips the agent notification", async () => {
    await seedInquiry();
    const { provider, sent } = fakeEmail();
    await processOutbox({ db, email: provider, agentEmail: null, ...base });
    expect(sent.map((m) => m.to)).toEqual(["jordan@example.com"]);
    const ev = await db.outboxEvent.findFirstOrThrow({ where: { type: "email.agent_notification" } });
    expect(ev.status).toBe("DONE");
    expect(ev.lastError).toBe("skipped: no recipient/provider");
  });

  test("concurrent runs send each email once", async () => {
    await seedInquiry();
    const { provider, sent } = fakeEmail();
    const deps = { db, email: provider, agentEmail: "agent@example.com", ...base };
    await Promise.all([processOutbox(deps), processOutbox(deps)]);
    expect(sent).toHaveLength(2);
    expect(await db.outboxEvent.count({ where: { status: "DONE" } })).toBe(3);
  });
});
