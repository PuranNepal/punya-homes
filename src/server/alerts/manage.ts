// Pure module (no `server-only`) so integration tests can import it.
// Every function re-verifies the signed link itself; nothing here trusts an id from the form alone.
import type { PrismaClient } from "@/generated/prisma/client";
import { verifyAlertToken } from "./tokens";

export const SEARCH_NAME_MAX = 80;
const FREQUENCIES = ["INSTANT", "DAILY", "WEEKLY"] as const;
export type ManageFrequency = (typeof FREQUENCIES)[number];

export type SearchEdit =
  | { type: "rename"; name: string }
  | { type: "frequency"; frequency: string }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "delete" };

/** The subscriber a manage link belongs to, if the link is genuine and not revoked. Changes nothing. */
async function subscriberFor(db: PrismaClient, token: string, secret: string, now: Date) {
  const claims = verifyAlertToken(token, "manage", secret, now);
  if (!claims || claims.kind !== "manage") return null;
  const subscriber = await db.alertSubscriber.findUnique({ where: { id: claims.subscriberId } });
  if (!subscriber || subscriber.tokenVersion !== claims.version) return null;
  return subscriber;
}

/** Data for the manage page. Opening the page changes nothing. */
export async function loadManage(db: PrismaClient, token: string, secret: string, now: Date) {
  const subscriber = await subscriberFor(db, token, secret, now);
  if (!subscriber) return null;
  const searches = await db.savedSearch.findMany({
    where: { subscriberId: subscriber.id, deletedAt: null },
    orderBy: { createdAt: "asc" },
  });
  return { subscriber, searches };
}

/** One line, no control characters. */
function cleanName(value: string): string {
  return value.replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Applies one edit to one of the link owner's searches. False if the link, the search, or the value is not valid. */
export async function updateSearch(
  db: PrismaClient,
  token: string,
  secret: string,
  now: Date,
  searchId: string,
  edit: SearchEdit,
): Promise<boolean> {
  const subscriber = await subscriberFor(db, token, secret, now);
  if (!subscriber || typeof searchId !== "string" || !searchId) return false;

  let data: { name?: string; frequency?: ManageFrequency; pausedAt?: Date | null; deletedAt?: Date };
  switch (edit.type) {
    case "rename": {
      const name = cleanName(edit.name);
      if (!name || Array.from(name).length > SEARCH_NAME_MAX) return false;
      data = { name };
      break;
    }
    case "frequency": {
      const frequency = FREQUENCIES.find((f) => f === edit.frequency);
      if (!frequency) return false;
      data = { frequency };
      break;
    }
    case "pause":
      data = { pausedAt: now };
      break;
    case "resume":
      data = { pausedAt: null };
      break;
    case "delete":
      data = { deletedAt: now };
      break;
  }
  // The subscriber id in the filter is what stops one person's link from changing someone else's search.
  return db.$transaction(async (tx) => {
    const { count } = await tx.savedSearch.updateMany({
      where: { id: searchId, subscriberId: subscriber.id, deletedAt: null },
      data,
    });
    // Resuming a search is an explicit "send me this one again", so it lifts "unsubscribe from all".
    // Every other search stays paused (unsubscribeAll paused them).
    if (count > 0 && edit.type === "resume" && subscriber.unsubscribedAt) {
      await tx.alertSubscriber.update({ where: { id: subscriber.id }, data: { unsubscribedAt: null } });
    }
    return count > 0;
  });
}

/**
 * "Unsubscribe from all alerts": pauses every live search too, so confirming or resuming one search
 * later never quietly turns the others back on.
 */
export async function unsubscribeAll(db: PrismaClient, token: string, secret: string, now: Date): Promise<boolean> {
  const subscriber = await subscriberFor(db, token, secret, now);
  if (!subscriber) return false;
  await db.$transaction([
    db.savedSearch.updateMany({ where: { subscriberId: subscriber.id, deletedAt: null, pausedAt: null }, data: { pausedAt: now } }),
    db.alertSubscriber.update({ where: { id: subscriber.id }, data: { unsubscribedAt: subscriber.unsubscribedAt ?? now } }),
  ]);
  return true;
}

/**
 * "Delete my information": records the request for Punya's team to complete, stops every alert at
 * once, and revokes every manage and unsubscribe link already sent.
 */
export async function requestDeletion(db: PrismaClient, token: string, secret: string, now: Date): Promise<boolean> {
  const subscriber = await subscriberFor(db, token, secret, now);
  if (!subscriber) return false;
  return db.$transaction(async (tx) => {
    // Version check inside the transaction too, so two clicks record one request.
    const { count } = await tx.alertSubscriber.updateMany({
      where: { id: subscriber.id, tokenVersion: subscriber.tokenVersion },
      data: { tokenVersion: { increment: 1 }, unsubscribedAt: subscriber.unsubscribedAt ?? now },
    });
    if (count === 0) return false;
    await tx.savedSearch.updateMany({ where: { subscriberId: subscriber.id, deletedAt: null }, data: { deletedAt: now } });
    await tx.dataDeletionRequest.create({
      data: { subscriberId: subscriber.id, leadId: subscriber.leadId, source: "alerts_manage", requestedAt: now },
    });
    return true;
  });
}

/** The search an unsubscribe link points to (deleted or not, so a repeat visit can say it's done). Changes nothing. */
export async function findSearchForUnsubscribe(db: PrismaClient, token: string, secret: string, now: Date) {
  const claims = verifyAlertToken(token, "unsubscribe", secret, now);
  if (!claims || claims.kind !== "unsubscribe") return null;
  const search = await db.savedSearch.findUnique({ where: { id: claims.savedSearchId }, include: { subscriber: true } });
  if (!search || search.subscriberId !== claims.subscriberId || search.subscriber.tokenVersion !== claims.version) return null;
  return search;
}

/** Unsubscribes the one search the link is for. Idempotent, so a repeated one-click POST still succeeds. */
export async function unsubscribeOne(
  db: PrismaClient,
  token: string,
  secret: string,
  now: Date,
): Promise<{ searchName: string; subscriberId: string; tokenVersion: number } | null> {
  const search = await findSearchForUnsubscribe(db, token, secret, now);
  if (!search) return null;
  if (!search.deletedAt) {
    await db.savedSearch.updateMany({ where: { id: search.id, deletedAt: null }, data: { deletedAt: now } });
  }
  return { searchName: search.name, subscriberId: search.subscriberId, tokenVersion: search.subscriber.tokenVersion };
}

/**
 * "Email me a manage link". Queues the email only if that address has a saved search that is still
 * live; the caller always shows the same neutral message, so this reveals nothing.
 */
export async function requestManageLink(db: PrismaClient, emailNormalized: string): Promise<void> {
  const subscriber = await db.alertSubscriber.findUnique({ where: { emailNormalized } });
  if (!subscriber) return;
  const live = await db.savedSearch.count({ where: { subscriberId: subscriber.id, deletedAt: null } });
  if (live === 0) return;
  await db.outboxEvent.create({ data: { type: "email.alert_manage_link", payload: { subscriberId: subscriber.id } } });
}
