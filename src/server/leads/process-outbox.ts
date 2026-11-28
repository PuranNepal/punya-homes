// Pure module (no `server-only`) so scripts/process-outbox.ts can run it under tsx.
// Never log personal data here: ids and event types only.
import type { PrismaClient } from "@/generated/prisma/client";
import type { SiteSettings } from "@/config/site-defaults";
import type { CrmProvider } from "@/server/crm/crm-provider";
import type { EmailProvider } from "@/server/email/email-provider";
import {
  agentNotificationEmail,
  alertConfirmationEmail,
  manageLinkEmail,
  searchAlertEmail,
  visitorConfirmationEmail,
  type InquiryEmailData,
} from "@/server/email/templates";
import type { ListingSnapshot, SavedListingEntry } from "./record-inquiry";
import type { AppEnv } from "@/server/config/env";
import { CONFIRM_LINK_TTL_MS, signAlertToken, siteUrl } from "@/server/alerts/tokens";
import type { SearchAlertPayload } from "@/server/alerts/run-alerts";

export type ProcessOutboxDeps = {
  db: PrismaClient;
  email: EmailProvider | null;
  crm: CrmProvider;
  settings: SiteSettings;
  agentEmail: string | null;
  /** Needed for alert emails: the signing secret and SITE_URL for absolute links. */
  links?: { secret: string; site: Pick<AppEnv, "SITE_URL"> };
  now?: Date;
  limit?: number;
};

export type ProcessOutboxResult = { done: number; retried: number; failed: number };

const MAX_ATTEMPTS = 5;
const CLAIM_LEASE_MS = 5 * 60_000;
const SKIPPED = "skipped: no recipient/provider";
const DONE_RETRY_DELAY_MS = 200;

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
    savedListings: (inquiry.savedListings as SavedListingEntry[] | null) ?? null,
    marketingConsent: consent?.granted === true && consent.withdrawnAt === null,
    receivedAt: inquiry.createdAt,
  };
}

function inquiryIdOf(payload: unknown): string {
  const id = (payload as { inquiryId?: unknown } | null)?.inquiryId;
  if (typeof id !== "string") throw new Error("outbox payload has no inquiryId");
  return id;
}

function savedSearchIdOf(payload: unknown): string {
  const id = (payload as { savedSearchId?: unknown } | null)?.savedSearchId;
  if (typeof id !== "string") throw new Error("outbox payload has no savedSearchId");
  return id;
}

function requireLinks(deps: ProcessOutboxDeps) {
  if (!deps.links) throw new Error("alert email links are not configured (signing secret / SITE_URL)");
  return deps.links;
}

async function handle(deps: ProcessOutboxDeps, event: { id: string; type: string; payload: unknown }): Promise<Outcome> {
  // The event id is stable across retries, so a provider can drop a resend of the same message.
  const idempotencyKey = event.id;
  switch (event.type) {
    case "email.alert_confirmation": {
      if (!deps.email) return { skipped: true };
      const links = requireLinks(deps);
      const search = await deps.db.savedSearch.findUnique({
        where: { id: savedSearchIdOf(event.payload) },
        include: { subscriber: true },
      });
      if (!search || search.deletedAt || search.confirmedAt) return { skipped: true };
      const token = signAlertToken(
        { kind: "confirm", savedSearchId: search.id, expiresAt: (deps.now ?? new Date()).getTime() + CONFIRM_LINK_TTL_MS },
        links.secret,
      );
      await deps.email.send({
        to: search.subscriber.email,
        ...alertConfirmationEmail(
          {
            name: search.subscriber.name,
            searchName: search.name,
            frequency: search.frequency,
            confirmUrl: siteUrl(links.site, `/alerts/confirm/${token}`),
          },
          deps.settings,
        ),
        idempotencyKey,
      });
      return { skipped: false };
    }
    case "email.alert_manage_link": {
      if (!deps.email) return { skipped: true };
      const links = requireLinks(deps);
      const id = (event.payload as { subscriberId?: unknown } | null)?.subscriberId;
      if (typeof id !== "string") throw new Error("outbox payload has no subscriberId");
      const subscriber = await deps.db.alertSubscriber.findUnique({ where: { id } });
      if (!subscriber) return { skipped: true };
      // Signed at send time with the current version, so a link requested before a deletion is never sent after it.
      const live = await deps.db.savedSearch.count({ where: { subscriberId: id, deletedAt: null } });
      if (live === 0) return { skipped: true };
      const token = signAlertToken({ kind: "manage", subscriberId: id, version: subscriber.tokenVersion }, links.secret);
      await deps.email.send({
        to: subscriber.email,
        ...manageLinkEmail({ name: subscriber.name, manageUrl: siteUrl(links.site, `/alerts/manage/${token}`) }, deps.settings),
        idempotencyKey,
      });
      return { skipped: false };
    }
    case "email.search_alert": {
      if (!deps.email) return { skipped: true };
      const links = requireLinks(deps);
      const payload = event.payload as Partial<SearchAlertPayload> | null;
      const homes = Array.isArray(payload?.homes) ? payload.homes : [];
      const search = await deps.db.savedSearch.findUnique({
        where: { id: savedSearchIdOf(payload) },
        include: { subscriber: true },
      });
      // Checked again at send time: a search stopped after it was queued is never emailed.
      if (!search || search.deletedAt || search.pausedAt || !search.confirmedAt || search.subscriber.unsubscribedAt) {
        return { skipped: true };
      }
      if (homes.length === 0) return { skipped: true };
      const version = search.subscriber.tokenVersion;
      const unsub = signAlertToken({ kind: "unsubscribe", savedSearchId: search.id, subscriberId: search.subscriberId, version }, links.secret);
      const manage = signAlertToken({ kind: "manage", subscriberId: search.subscriberId, version }, links.secret);
      await deps.email.send({
        to: search.subscriber.email,
        ...searchAlertEmail(
          {
            name: search.subscriber.name,
            searchName: search.name,
            homes,
            total: typeof payload?.total === "number" ? payload.total : homes.length,
            searchUrl: siteUrl(links.site, search.query ? `/search?${search.query}` : "/search"),
            manageUrl: siteUrl(links.site, `/alerts/manage/${manage}`),
            unsubscribeUrl: siteUrl(links.site, `/alerts/unsubscribe/${unsub}`),
            oneClickUrl: siteUrl(links.site, `/alerts/unsubscribe/${unsub}/one-click`),
            siteUrl: (path) => siteUrl(links.site, path),
          },
          deps.settings,
        ),
        idempotencyKey,
      });
      return { skipped: false };
    }
  }
  const inquiryId = inquiryIdOf(event.payload);
  switch (event.type) {
    case "crm.sync_inquiry":
      await deps.crm.syncInquiry(inquiryId);
      return { skipped: false };
    case "email.agent_notification": {
      if (!deps.email || !deps.agentEmail) return { skipped: true };
      const data = await loadEmailData(deps.db, inquiryId);
      await deps.email.send({ to: deps.agentEmail, ...agentNotificationEmail(data, deps.settings), idempotencyKey });
      return { skipped: false };
    }
    case "email.visitor_confirmation": {
      if (!deps.email) return { skipped: true };
      const data = await loadEmailData(deps.db, inquiryId);
      if (!data.email) return { skipped: true };
      await deps.email.send({ to: data.email, ...visitorConfirmationEmail(data, deps.settings), idempotencyKey });
      return { skipped: false };
    }
    default:
      throw new Error(`unknown outbox event type: ${event.type}`);
  }
}

/** Errors may carry personal data in odd cases; keep only the message, capped. */
function errorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

async function markDone(db: PrismaClient, id: string, now: Date, outcome: Outcome): Promise<boolean> {
  const data = { status: "DONE" as const, processedAt: now, lastError: outcome.skipped ? SKIPPED : null };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await db.outboxEvent.update({ where: { id }, data });
      return true;
    } catch {
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, DONE_RETRY_DELAY_MS));
    }
  }
  return false;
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

    let outcome: Outcome;
    try {
      outcome = await handle(deps, event);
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
      continue;
    }

    // The work succeeded, so it must never be retried with backoff (that would send a duplicate).
    // If the DONE write fails twice, the claim lease stays in place and the event id is logged.
    if (await markDone(db, event.id, now, outcome)) result.done++;
    else console.error(`outbox event ${event.id} succeeded but could not be marked DONE; left leased`);
  }
  return result;
}
