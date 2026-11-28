"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { normalizeEmail } from "@/domain/inquiry";
import { confirmSavedSearch } from "@/server/alerts/confirm";
import {
  requestDeletion,
  requestManageLink,
  unsubscribeAll,
  unsubscribeOne,
  updateSearch,
  type SearchEdit,
} from "@/server/alerts/manage";
import { matchingListingIds } from "@/server/alerts/matches";
import { signAlertToken } from "@/server/alerts/tokens";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getListingService } from "@/server/listings/listing-service";
import { runOutboxNow } from "@/server/leads/outbox";
import { getSigningSecret, issueFormToken, verifyFormToken } from "@/server/security/form-token";
import { clientIp, hashIp } from "@/server/security/ip";
import { createMemoryRateLimiter } from "@/server/security/rate-limit";

export type ConfirmState =
  | { status: "idle" }
  | { status: "confirmed"; managePath: string }
  | { status: "invalid" }
  | { status: "error" };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** POST from the confirmation page's button. Opening the link alone never confirms. */
export async function confirmAlerts(_prev: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const secret = getSigningSecret(getEnv());
  try {
    const service = getListingService();
    const result = await confirmSavedSearch(getDb(), {
      token: text(formData, "token"),
      secret,
      now: new Date(),
      matchIds: (query) => matchingListingIds((c) => service.search(c), query),
    });
    if (!result) return { status: "invalid" };
    const manage = signAlertToken({ kind: "manage", subscriberId: result.subscriberId, version: result.tokenVersion }, secret);
    return { status: "confirmed", managePath: `/alerts/manage/${manage}` };
  } catch (err) {
    console.error("Confirm alerts failed", err instanceof Error ? err.name : "unknown error");
    return { status: "error" };
  }
}

// ---------------------------------------------------------------------------------------------
// Manage page (signed manage link)

/** Edits one search from the manage page, then re-renders it. The link is re-verified on every POST. */
export async function manageSearch(formData: FormData): Promise<void> {
  const token = text(formData, "token");
  const op = text(formData, "op");
  let edit: SearchEdit | null = null;
  if (op === "rename") edit = { type: "rename", name: text(formData, "name").slice(0, 500) };
  else if (op === "frequency") edit = { type: "frequency", frequency: text(formData, "frequency") };
  else if (op === "pause" || op === "resume" || op === "delete") edit = { type: op };
  if (edit) {
    try {
      await updateSearch(getDb(), token, getSigningSecret(getEnv()), new Date(), text(formData, "searchId"), edit);
    } catch (err) {
      console.error("Manage search failed", err instanceof Error ? err.name : "unknown error");
    }
  }
  revalidatePath("/alerts/manage/[token]", "page");
}

export type AccountState =
  | { status: "idle" }
  | { status: "unsubscribed" }
  | { status: "deleted" }
  | { status: "needs_confirm" }
  | { status: "invalid" }
  | { status: "error" };

/** "Unsubscribe from all alerts" and "Delete my information". */
export async function manageAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const token = text(formData, "token");
  const op = text(formData, "op");
  const secret = getSigningSecret(getEnv());
  try {
    if (op === "unsubscribe_all") {
      return (await unsubscribeAll(getDb(), token, secret, new Date())) ? { status: "unsubscribed" } : { status: "invalid" };
    }
    if (op === "delete") {
      if (text(formData, "confirmDelete") !== "on") return { status: "needs_confirm" };
      return (await requestDeletion(getDb(), token, secret, new Date())) ? { status: "deleted" } : { status: "invalid" };
    }
    return { status: "invalid" };
  } catch (err) {
    console.error("Manage account failed", err instanceof Error ? err.name : "unknown error");
    return { status: "error" };
  }
}

// ---------------------------------------------------------------------------------------------
// Unsubscribe page (signed unsubscribe link)

export type UnsubscribeState =
  | { status: "idle" }
  | { status: "done"; searchName: string; managePath: string }
  | { status: "invalid" }
  | { status: "error" };

export async function unsubscribeSearch(_prev: UnsubscribeState, formData: FormData): Promise<UnsubscribeState> {
  const secret = getSigningSecret(getEnv());
  try {
    const result = await unsubscribeOne(getDb(), text(formData, "token"), secret, new Date());
    if (!result) return { status: "invalid" };
    const manage = signAlertToken({ kind: "manage", subscriberId: result.subscriberId, version: result.tokenVersion }, secret);
    return { status: "done", searchName: result.searchName, managePath: `/alerts/manage/${manage}` };
  } catch (err) {
    console.error("Unsubscribe failed", err instanceof Error ? err.name : "unknown error");
    return { status: "error" };
  }
}

// ---------------------------------------------------------------------------------------------
// "Email me a manage link" (no link yet)

export type ManageLinkState =
  | { status: "idle"; token: string }
  | { status: "error"; token: string; error: string; email: string }
  | { status: "sent"; token: string };

const linkIpLimiter = createMemoryRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const linkEmailLimiter = createMemoryRateLimiter({ limit: 3, windowMs: 60 * 60 * 1000 });
const RETRY_BACKDATE_MS = 10_000; // must exceed the form token minimum age (3 s)

/**
 * Always answers with the same neutral message for a well-formed email, so the form never reveals
 * whether an address has saved searches. Same protections as the other forms. Never throws.
 */
export async function requestManageLinkAction(_prev: ManageLinkState, formData: FormData): Promise<ManageLinkState> {
  const now = new Date();
  const secret = getSigningSecret(getEnv());
  const sent = (): ManageLinkState => ({ status: "sent", token: issueFormToken(secret, new Date()) });
  const email = text(formData, "email").trim();

  if (text(formData, "website").trim() !== "") return sent();
  const submittedToken = text(formData, "token");
  const check = verifyFormToken(submittedToken, secret, now);
  if (!check.ok) {
    if (check.reason === "too_fast") return sent();
    return {
      status: "error",
      token: issueFormToken(secret, new Date(now.getTime() - RETRY_BACKDATE_MS)),
      error: "This form has expired. Please submit it again.",
      email,
    };
  }
  if (!email || !z.email().max(254).safeParse(email).success) {
    return { status: "error", token: submittedToken, error: "Please enter a valid email address.", email };
  }

  const emailNormalized = normalizeEmail(email);
  const ipHash = hashIp(clientIp(await headers()), secret);
  const nowMs = now.getTime();
  const ipHit = ipHash ? linkIpLimiter.hit(`ip:${ipHash}`, nowMs) : { allowed: true };
  if (!ipHit.allowed) {
    return { status: "error", token: submittedToken, error: "Too many requests. Please wait a few minutes and try again.", email };
  }
  // Per-address limit answers neutrally too, so it can't be used to probe either.
  if (!linkEmailLimiter.hit(`email:${emailNormalized}`, nowMs).allowed) return sent();

  try {
    await requestManageLink(getDb(), emailNormalized);
    after(async () => {
      try {
        await runOutboxNow();
      } catch (err) {
        console.error("Outbox run failed", err instanceof Error ? err.name : "unknown error");
      }
    });
  } catch (err) {
    console.error("Manage link request failed", err instanceof Error ? err.name : "unknown error");
  }
  return sent();
}
