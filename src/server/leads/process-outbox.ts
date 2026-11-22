// Pure module (no `server-only`) so scripts/process-outbox.ts can run it under tsx.
// Never log personal data here: ids and event types only.
import type { PrismaClient } from "@/generated/prisma/client";
import type { SiteSettings } from "@/config/site-defaults";
import type { CrmProvider } from "@/server/crm/crm-provider";
import type { EmailProvider } from "@/server/email/email-provider";
import {
  agentNotificationEmail,
  visitorConfirmationEmail,
  type InquiryEmailData,
} from "@/server/email/templates";
import type { ListingSnapshot } from "./record-inquiry";

export type ProcessOutboxDeps = {
  db: PrismaClient;
  email: EmailProvider | null;
  crm: CrmProvider;
  settings: SiteSettings;
  agentEmail: string | null;
  now?: Date;
  limit?: number;
};

export type ProcessOutboxResult = { done: number; retried: number; failed: number };

const MAX_ATTEMPTS = 5;
const CLAIM_LEASE_MS = 5 * 60_000;
const SKIPPED = "skipped: no recipient/provider";

type Outcome = { skipped: boolean };

async function loadEmailData(db: PrismaClient, inquiryId: string): Promise<InquiryEmailData> {
  const inquiry = await db.inquiry.findUniqueOrThrow({
    where: { id: inquiryId },
    include: { lead: true, showing: true },
  });
  const consent = await db.consentRecord.findFirst({
    where: { leadId: inquiry.leadId, kind: "marketing_email" },
    orderBy: { createdAt: "desc" },
  });
  return {
    kind: inquiry.type,
    leadName: inquiry.lead.name,
    email: inquiry.lead.email,
    phone: inquiry.lead.phone,
    message: inquiry.message,
    listing: (inquiry.listingSnapshot as ListingSnapshot | null) ?? null,
    listingFound: inquiry.listingFound,
    listingId: inquiry.listingId,
    showing: inquiry.showing
      ? { preferredDate: inquiry.showing.preferredDate, preferredTime: inquiry.showing.preferredTime }
      : null,
    preferences: inquiry.preferences,
    marketingConsent: consent?.granted === true && consent.withdrawnAt === null,
    receivedAt: inquiry.createdAt,
  };
}

function inquiryIdOf(payload: unknown): string {
  const id = (payload as { inquiryId?: unknown } | null)?.inquiryId;
  if (typeof id !== "string") throw new Error("outbox payload has no inquiryId");
  return id;
}

async function handle(deps: ProcessOutboxDeps, type: string, payload: unknown): Promise<Outcome> {
  const inquiryId = inquiryIdOf(payload);
  switch (type) {
    case "crm.sync_inquiry":
      await deps.crm.syncInquiry(inquiryId);
      return { skipped: false };
    case "email.agent_notification": {
      if (!deps.email || !deps.agentEmail) return { skipped: true };
      const data = await loadEmailData(deps.db, inquiryId);
      await deps.email.send({ to: deps.agentEmail, ...agentNotificationEmail(data, deps.settings) });
      return { skipped: false };
    }
    case "email.visitor_confirmation": {
      if (!deps.email) return { skipped: true };
      const data = await loadEmailData(deps.db, inquiryId);
      if (!data.email) return { skipped: true };
      await deps.email.send({ to: data.email, ...visitorConfirmationEmail(data, deps.settings) });
      return { skipped: false };
    }
    default:
      throw new Error(`unknown outbox event type: ${type}`);
  }
}

/** Errors may carry personal data in odd cases; keep only the message, capped. */
function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

export async function processOutbox(deps: ProcessOutboxDeps): Promise<ProcessOutboxResult> {
  const { db } = deps;
  const now = deps.now ?? new Date();
  const result: ProcessOutboxResult = { done: 0, retried: 0, failed: 0 };

  const events = await db.outboxEvent.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: now } },
    orderBy: { createdAt: "asc" },
    take: deps.limit ?? 20,
  });

  for (const event of events) {
    // Claim: only one runner wins the attempts transition. The lease pushes nextAttemptAt out so a
    // later run does not pick the event up while this one is still working (or if it crashes).
    const claimed = await db.outboxEvent.updateMany({
      where: { id: event.id, status: "PENDING", attempts: event.attempts },
      data: { attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + CLAIM_LEASE_MS) },
    });
    if (claimed.count === 0) continue;
    const attempts = event.attempts + 1;

    try {
      const outcome = await handle(deps, event.type, event.payload);
      await db.outboxEvent.update({
        where: { id: event.id },
        data: { status: "DONE", processedAt: now, lastError: outcome.skipped ? SKIPPED : null },
      });
      result.done++;
    } catch (error) {
      const lastError = errorMessage(error);
      if (attempts < MAX_ATTEMPTS) {
        await db.outboxEvent.update({
          where: { id: event.id },
          data: { lastError, nextAttemptAt: new Date(now.getTime() + 2 ** attempts * 60_000) },
        });
        result.retried++;
      } else {
        await db.outboxEvent.update({
          where: { id: event.id },
          data: { status: "FAILED", lastError, processedAt: now },
        });
        result.failed++;
      }
      console.error(`outbox event ${event.id} (${event.type}) failed, attempt ${attempts}`);
    }
  }
  return result;
}
