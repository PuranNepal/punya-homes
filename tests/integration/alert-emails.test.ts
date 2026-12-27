import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { parseEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { LocalCrmProvider } from "@/server/crm/local-crm";
import type { EmailMessage, EmailProvider } from "@/server/email/email-provider";
import { processOutbox } from "@/server/leads/process-outbox";
import { saveSearch } from "@/server/alerts/save-search";
import { verifyAlertToken } from "@/server/alerts/tokens";

const db = getDb();
const SECRET = "integration-alert-secret-at-least-32-chars";
// The queue only picks up events due by "now", so use the real clock (events are created with it).
const nowPlus = (ms = 1000) => new Date(Date.now() + ms);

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

function capture() {
  const sent: EmailMessage[] = [];
  const email: EmailProvider = { key: "fake", send: async (m) => void sent.push(m) };
  return { sent, email };
}

const links = { secret: SECRET, site: parseEnv({ SITE_URL: "https://demo.example.app" }) };

describe("alert confirmation email via the outbox", () => {
  test("goes to the visitor with a working 72-hour confirm link", async () => {
    const saved = await saveSearch(db, {
      name: "Ada Buyer",
      email: "Ada@Example.com",
      emailNormalized: "ada@example.com",
      searchName: "Franklin",
      query: "city=franklin",
      frequency: "WEEKLY",
      marketingConsent: false,
      submissionToken: "t-1",
      ipHash: null,
    });
    if ("limitReached" in saved) throw new Error("unexpected limit");

    const { sent, email } = capture();
    await processOutbox({ db, email, crm: new LocalCrmProvider(), settings: SITE_DEFAULTS, agentEmail: "agent@example.test", links, now: nowPlus() });

    const confirmation = sent.find((m) => m.tag === "alert_confirmation");
    expect(confirmation?.to).toBe("Ada@Example.com");
    const url = /https:\/\/demo\.example\.app\/alerts\/confirm\/(\S+)/.exec(confirmation!.text)?.[1];
    expect(url).toBeTruthy();
    const claims = verifyAlertToken(url!, "confirm", SECRET, nowPlus());
    expect(claims).toMatchObject({ kind: "confirm", savedSearchId: saved.savedSearchId });
    expect(verifyAlertToken(url!, "confirm", SECRET, nowPlus(73 * 3600_000))).toBeNull();

    expect(sent.find((m) => m.tag === "agent_notification")?.subject).toBe("New saved search: Ada Buyer");
    expect(await db.outboxEvent.count({ where: { status: "DONE" } })).toBe(3);
  });

  test("without link settings the confirmation stays queued (retried), never sent half-built", async () => {
    await saveSearch(db, {
      name: "Ada Buyer",
      email: "ada@example.com",
      emailNormalized: "ada@example.com",
      searchName: "All homes",
      query: "",
      frequency: "DAILY",
      marketingConsent: false,
      submissionToken: "t-2",
      ipHash: null,
    });
    const { sent, email } = capture();
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...a: unknown[]) => void errors.push(a);
    try {
      await processOutbox({ db, email, crm: new LocalCrmProvider(), settings: SITE_DEFAULTS, agentEmail: null, now: nowPlus() });
    } finally {
      console.error = original;
    }
    expect(sent.some((m) => m.tag === "alert_confirmation")).toBe(false);
    const event = await db.outboxEvent.findFirstOrThrow({ where: { type: "email.alert_confirmation" } });
    expect(event.status).toBe("PENDING");
    expect(event.attempts).toBe(1);
  });
});

describe("manage link email via the outbox", () => {
  test("sends a working manage link signed with the current version", async () => {
    const saved = await saveSearch(db, {
      name: "Ada Buyer",
      email: "ada@example.com",
      emailNormalized: "ada@example.com",
      searchName: "Franklin",
      query: "city=franklin",
      frequency: "DAILY",
      marketingConsent: false,
      submissionToken: "t-3",
      ipHash: null,
    });
    if ("limitReached" in saved) throw new Error("unexpected limit");
    const { subscriberId } = await db.savedSearch.findUniqueOrThrow({ where: { id: saved.savedSearchId } });
    await db.outboxEvent.deleteMany();
    await db.outboxEvent.create({ data: { type: "email.alert_manage_link", payload: { subscriberId } } });

    const { sent, email } = capture();
    await processOutbox({ db, email, crm: new LocalCrmProvider(), settings: SITE_DEFAULTS, agentEmail: null, links, now: nowPlus() });
    const m = sent.find((x) => x.tag === "alert_manage_link");
    expect(m?.subject).toBe("Your Punya Homes alert settings");
    const token = /https:\/\/demo\.example\.app\/alerts\/manage\/(\S+)/.exec(m!.text)?.[1];
    expect(verifyAlertToken(token!, "manage", SECRET, nowPlus())).toMatchObject({ subscriberId, version: 1 });
  });
});
