// Pure module (no `server-only`) so integration tests can import it.
import type { PrismaClient } from "@/generated/prisma/client";
import { verifyAlertToken } from "./tokens";

/** The saved search a confirmation link points to, if the link is valid and the search still exists. Changes nothing. */
export async function findSearchForConfirm(db: PrismaClient, token: string, secret: string, now: Date) {
  const claims = verifyAlertToken(token, "confirm", secret, now);
  if (!claims || claims.kind !== "confirm") return null;
  const search = await db.savedSearch.findUnique({ where: { id: claims.savedSearchId }, include: { subscriber: true } });
  if (!search || search.deletedAt) return null;
  return search;
}

export type ConfirmResult = {
  status: "confirmed" | "already";
  searchName: string;
  subscriberId: string;
  tokenVersion: number;
};

/**
 * Turns a saved search on (only from a button POST, never from just opening the link).
 * The current matches become the baseline, so the first alert contains only homes that are new.
 * Idempotent: confirming again changes nothing.
 */
export async function confirmSavedSearch(
  db: PrismaClient,
  opts: { token: string; secret: string; now: Date; matchIds: (query: string) => Promise<string[]> },
): Promise<ConfirmResult | null> {
  const search = await findSearchForConfirm(db, opts.token, opts.secret, opts.now);
  if (!search) return null;
  const base = { searchName: search.name, subscriberId: search.subscriberId, tokenVersion: search.subscriber.tokenVersion };
  if (search.confirmedAt) return { status: "already", ...base };

  const baseline = await opts.matchIds(search.query);
  const updated = await db.$transaction(async (tx) => {
    const { count } = await tx.savedSearch.updateMany({
      where: { id: search.id, confirmedAt: null, deletedAt: null },
      // Confirming is an explicit "send me this one", so it also lifts a pause from "unsubscribe from all".
      data: { confirmedAt: opts.now, seenListingIds: baseline, pausedAt: null },
    });
    if (count > 0 && search.subscriber.unsubscribedAt) {
      await tx.alertSubscriber.update({ where: { id: search.subscriberId }, data: { unsubscribedAt: null } });
    }
    return count > 0;
  });
  return { status: updated ? "confirmed" : "already", ...base };
}
