// Pure module (no `server-only`) so integration tests can import it.
import type { PrismaClient } from "@/generated/prisma/client";
import { MARKETING_CONSENT_VERSION } from "@/domain/inquiry";
import { findOrCreateLead, isUniqueViolation } from "@/server/leads/record-inquiry";
import { CONFIRM_LINK_TTL_MS } from "./tokens";

export const SEARCH_ALERTS_CONSENT_VERSION = "search-alerts-v1";
export const MAX_SAVED_SEARCHES = 10;

export type AlertFrequencyValue = "INSTANT" | "DAILY" | "WEEKLY";

export type SaveSearchInput = {
  name: string;
  email: string;
  emailNormalized: string;
  searchName: string;
  /** Canonical query string (re-canonicalized on the server before it gets here). */
  query: string;
  frequency: AlertFrequencyValue;
  marketingConsent: boolean;
  submissionToken: string;
  ipHash: string | null;
};

export type SaveSearchResult = { savedSearchId: string; duplicate: boolean } | { limitReached: true };

async function attempt(db: PrismaClient, input: SaveSearchInput): Promise<SaveSearchResult> {
  return db.$transaction(async (tx) => {
    const existing = await tx.inquiry.findUnique({ where: { submissionToken: input.submissionToken } });
    if (existing) {
      const prefs = existing.preferences as { savedSearchId?: string } | null;
      if (prefs?.savedSearchId) return { savedSearchId: prefs.savedSearchId, duplicate: true };
    }

    // Check the limit before writing anything.
    let subscriber = await tx.alertSubscriber.findUnique({ where: { emailNormalized: input.emailNormalized } });
    if (subscriber) {
      // An unconfirmed search whose confirmation link has expired doesn't count, so someone typing
      // another person's email can't fill that person's limit for long.
      const confirmCutoff = new Date(Date.now() - CONFIRM_LINK_TTL_MS);
      const active = await tx.savedSearch.count({
        where: {
          subscriberId: subscriber.id,
          deletedAt: null,
          OR: [{ confirmedAt: { not: null } }, { createdAt: { gte: confirmCutoff } }],
        },
      });
      if (active >= MAX_SAVED_SEARCHES) return { limitReached: true };
    }

    const lead = await findOrCreateLead(tx, {
      name: input.name,
      email: input.email,
      emailNormalized: input.emailNormalized,
      phone: null,
      phoneNormalized: null,
    });

    if (!subscriber) {
      subscriber = await tx.alertSubscriber.create({
        data: { emailNormalized: input.emailNormalized, email: input.email, name: input.name, leadId: lead.id },
      });
    } else if (!subscriber.leadId) {
      subscriber = await tx.alertSubscriber.update({ where: { id: subscriber.id }, data: { leadId: lead.id } });
    }

    // Every saved search needs its own confirmation click before it sends anything.
    const search = await tx.savedSearch.create({
      data: {
        subscriberId: subscriber.id,
        name: input.searchName,
        query: input.query,
        frequency: input.frequency,
      },
    });

    const inquiry = await tx.inquiry.create({
      data: {
        leadId: lead.id,
        type: "ALERT_REQUEST",
        preferences: { query: input.query, frequency: input.frequency, savedSearchId: search.id, searchName: input.searchName },
        submissionToken: input.submissionToken,
      },
    });

    await tx.activity.create({
      data: { leadId: lead.id, kind: "saved_search", summary: `Saved search: ${input.searchName}` },
    });

    await tx.consentRecord.createMany({
      data: [
        {
          leadId: lead.id,
          kind: "search_alerts",
          granted: true,
          textVersion: SEARCH_ALERTS_CONSENT_VERSION,
          ipHash: input.ipHash,
        },
        {
          leadId: lead.id,
          kind: "marketing_email",
          granted: input.marketingConsent,
          textVersion: MARKETING_CONSENT_VERSION,
          ipHash: input.ipHash,
        },
      ],
    });

    await tx.outboxEvent.createMany({
      data: [
        { type: "email.alert_confirmation", payload: { savedSearchId: search.id } },
        { type: "email.agent_notification", payload: { inquiryId: inquiry.id } },
        { type: "crm.sync_inquiry", payload: { inquiryId: inquiry.id } },
      ],
    });

    return { savedSearchId: search.id, duplicate: false };
  });
}

/**
 * Saves a search in one transaction: lead, inquiry (ALERT_REQUEST), activity, consents, subscriber,
 * an unconfirmed saved search, and the confirmation email + agent notification in the outbox.
 * A unique-constraint race (same token, or the same new email at once) is retried once.
 */
export async function saveSearch(db: PrismaClient, input: SaveSearchInput): Promise<SaveSearchResult> {
  try {
    return await attempt(db, input);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return attempt(db, input);
  }
}
