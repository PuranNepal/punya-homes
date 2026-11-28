// Pure module (no `server-only`) so scripts/run-alerts.ts can run it under tsx.
// Never log personal data here: ids and counts only.
import type { PrismaClient } from "@/generated/prisma/client";
import type { Listing } from "@/domain/listing";
import { formatBaths, formatBeds, formatPrice, formatSqft, listingPath } from "@/domain/format";
import { MARKETS } from "@/config/markets";
import { parseSearchParams } from "@/domain/search-params";
import type { SearchFn } from "./matches";

/** What an alert email shows for one home, captured when the alert is queued. */
export type AlertHome = {
  listingId: string;
  isDemo: boolean;
  price: string;
  address: string;
  facts: string;
  path: string;
};

export type SearchAlertPayload = {
  savedSearchId: string;
  /** The new homes shown in the email (at most ALERT_MAX_HOMES). */
  listingIds: string[];
  /** How many new homes there were in total. */
  total: number;
  homes: AlertHome[];
};

export const ALERT_MAX_HOMES = 10;
const MATCH_LIMIT = 200;
const SEEN_CAP = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const INTERVAL_MS = { INSTANT: 0, DAILY: DAY_MS, WEEKLY: 7 * DAY_MS } as const;

export function alertHome(l: Listing): AlertHome {
  const street = l.address.displayAddress ? `${l.address.line1}, ` : "";
  return {
    listingId: l.ref.listingId,
    isDemo: l.isDemo,
    price: formatPrice(l.price),
    address: `${street}${l.address.city}, TN ${l.address.postalCode}`,
    facts: [formatBeds(l.beds), formatBaths(l.bathsFull, l.bathsHalf), formatSqft(l.sqft)].filter(Boolean).join(" · "),
    path: listingPath(l),
  };
}

function seenIds(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Checks every due saved search once and queues an alert email for the ones with new homes.
 * Due: confirmed, not paused, not deleted, subscriber not unsubscribed, and not run within the
 * search's interval. Each search is updated in its own transaction together with its outbox
 * insert, guarded on the lastRunAt it read, so overlapping runs never queue the same alert twice.
 */
export async function runAlerts(deps: { db: PrismaClient; search: SearchFn; now: Date }): Promise<{ checked: number; queued: number }> {
  const { db, now } = deps;
  const candidates = await db.savedSearch.findMany({
    where: { confirmedAt: { not: null }, pausedAt: null, deletedAt: null, subscriber: { unsubscribedAt: null } },
    orderBy: { createdAt: "asc" },
  });
  let checked = 0;
  let queued = 0;
  for (const s of candidates) {
    if (s.lastRunAt && now.getTime() - s.lastRunAt.getTime() < INTERVAL_MS[s.frequency]) continue;
    checked++;
    try {
      const { criteria } = parseSearchParams(Object.fromEntries(new URLSearchParams(s.query)), MARKETS);
      const result = await deps.search({ ...criteria, sort: "newest", page: 1, pageSize: MATCH_LIMIT });
      const seen = seenIds(s.seenListingIds);
      const seenSet = new Set(seen);
      const fresh = result.listings.filter((l) => !seenSet.has(l.ref.listingId));
      const matchIds = result.listings.map((l) => l.ref.listingId);

      const sent = await db.$transaction(async (tx) => {
        const { count } = await tx.savedSearch.updateMany({
          where: { id: s.id, lastRunAt: s.lastRunAt, deletedAt: null, pausedAt: null },
          // Current matches first, so the cap only ever drops ids that no longer match.
          data: { lastRunAt: now, seenListingIds: [...new Set([...matchIds, ...seen])].slice(0, SEEN_CAP) },
        });
        if (count === 0 || fresh.length === 0) return false;
        const shown = fresh.slice(0, ALERT_MAX_HOMES);
        const payload: SearchAlertPayload = {
          savedSearchId: s.id,
          listingIds: shown.map((l) => l.ref.listingId),
          total: fresh.length,
          homes: shown.map(alertHome),
        };
        await tx.outboxEvent.create({ data: { type: "email.search_alert", payload } });
        return true;
      });
      if (sent) queued++;
    } catch (err) {
      // One failing search must not stop the others; it is retried on the next run.
      console.error(`Alert check failed for search ${s.id}`, err instanceof Error ? err.name : "unknown error");
    }
  }
  return { checked, queued };
}
