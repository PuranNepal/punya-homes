"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { MARKETS } from "@/config/markets";
import { normalizeEmail } from "@/domain/inquiry";
import { describeSearch } from "@/domain/search-summary";
import { parseSearchParams, toQueryString } from "@/domain/search-params";
import { saveSearch, type AlertFrequencyValue } from "@/server/alerts/save-search";
import { maskEmail } from "@/server/alerts/tokens";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { runOutboxNow } from "@/server/leads/outbox";
import { clientIp, hashIp } from "@/server/security/ip";
import { getSigningSecret, issueFormToken, verifyFormToken } from "@/server/security/form-token";
import { createMemoryRateLimiter } from "@/server/security/rate-limit";

type FieldKey = "name" | "email" | "searchName" | "frequency" | "consent" | "form";

export type SaveSearchState =
  | { status: "idle"; token: string }
  | { status: "error"; token: string; errors: Partial<Record<FieldKey, string>>; values: Record<string, string> }
  | { status: "success"; token: string; maskedEmail: string };

const ipLimiter = createMemoryRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const emailLimiter = createMemoryRateLimiter({ limit: 10, windowMs: 24 * 60 * 60 * 1000 });
const RETRY_BACKDATE_MS = 10_000; // must exceed the form token minimum age (3 s)

const FREQUENCIES: Record<string, AlertFrequencyValue> = { instant: "INSTANT", daily: "DAILY", weekly: "WEEKLY" };
const emailSchema = z.email().max(254);

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** One line, no control characters, at most `max` characters. */
function cleanLine(value: string, max: number): string {
  return Array.from(value.replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim())
    .slice(0, max)
    .join("")
    .trim();
}

/**
 * Saves a search for email alerts. Same protections as the inquiry forms: honeypot, signed form
 * token (minimum fill time; kept on errors so a quick retry is never dropped), validation, then
 * rate limits. The query is re-canonicalized here, never trusted raw. Never throws.
 */
export async function submitSaveSearch(_prev: SaveSearchState, formData: FormData): Promise<SaveSearchState> {
  const now = new Date();
  const env = getEnv();
  const secret = getSigningSecret(env);
  const newToken = () => issueFormToken(secret, new Date());

  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && key !== "token" && key !== "website" && !key.startsWith("$ACTION")) {
      values[key] = value;
    }
  }
  const fail = (errors: Partial<Record<FieldKey, string>>, token: string): SaveSearchState => ({
    status: "error",
    token,
    errors,
    values,
  });
  const fakeSuccess = (): SaveSearchState => ({ status: "success", token: newToken(), maskedEmail: maskEmail(values.email ?? "") });

  if (text(formData, "website").trim() !== "") return fakeSuccess();

  const submittedToken = text(formData, "token");
  const check = verifyFormToken(submittedToken, secret, now);
  if (!check.ok) {
    if (check.reason === "too_fast") return fakeSuccess();
    return fail({ form: "This form has expired. Please submit it again." }, issueFormToken(secret, new Date(now.getTime() - RETRY_BACKDATE_MS)));
  }

  // Validate.
  const errors: Partial<Record<FieldKey, string>> = {};
  const name = cleanLine(text(formData, "name"), 100);
  if (!name) errors.name = "Please enter your name.";
  const email = text(formData, "email").trim();
  if (!email) errors.email = "Please enter your email address.";
  else if (!emailSchema.safeParse(email).success) errors.email = "Please enter a valid email address.";
  const frequency = FREQUENCIES[text(formData, "frequency")];
  if (!frequency) errors.frequency = "Please choose how often to get alerts.";
  if (text(formData, "alertsConsent") !== "on") errors.consent = "Please confirm you want email alerts.";
  if (Object.keys(errors).length > 0) return fail(errors, submittedToken);

  const parsed = parseSearchParams(Object.fromEntries(new URLSearchParams(text(formData, "query").slice(0, 2000))), MARKETS);
  // A saved search is about which homes match, so page and view are dropped.
  const query = toQueryString({ criteria: { ...parsed.criteria, page: 1 }, view: "list" });
  const searchName = cleanLine(text(formData, "searchName"), 80) || describeSearch(parsed.criteria, MARKETS);
  const emailNormalized = normalizeEmail(email);

  // Rate limits: only valid submissions count.
  const ipHash = hashIp(clientIp(await headers()), secret);
  const nowMs = now.getTime();
  const ipHit = ipHash ? ipLimiter.hit(`ip:${ipHash}`, nowMs) : { allowed: true };
  const emailHit = emailLimiter.hit(`email:${emailNormalized}`, nowMs);
  if (!ipHit.allowed || !emailHit.allowed) {
    return fail({ form: "Too many requests. Please wait a few minutes and try again." }, submittedToken);
  }

  // Same token + same content dedupes; a different search on a reused token is still saved.
  const contentHash = createHash("sha256")
    .update(JSON.stringify([emailNormalized, query, frequency, searchName]))
    .digest("base64url");

  let result;
  try {
    result = await saveSearch(getDb(), {
      name,
      email,
      emailNormalized,
      searchName,
      query,
      frequency,
      marketingConsent: text(formData, "marketingConsent") === "on",
      submissionToken: `${check.nonce}.${contentHash}`,
      ipHash,
    });
  } catch (err) {
    console.error("Save search failed", err instanceof Error ? err.name : "unknown error");
    return fail({ form: "We couldn't save your search. Please try again in a moment." }, submittedToken);
  }
  if ("limitReached" in result) {
    return fail(
      { form: "You already have 10 saved searches. Remove one from the link in any alert email to add another." },
      submittedToken,
    );
  }

  try {
    after(async () => {
      try {
        await runOutboxNow();
      } catch (err) {
        console.error("Outbox run failed", err instanceof Error ? err.name : "unknown error");
      }
    });
  } catch (err) {
    console.error("Could not schedule the outbox", err instanceof Error ? err.name : "unknown error");
  }

  return { status: "success", token: newToken(), maskedEmail: maskEmail(email) };
}
