"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { normalizeEmail, validateInquiry, type FieldErrors, type InquiryKind } from "@/domain/inquiry";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { runOutboxNow } from "@/server/leads/outbox";
import { recordInquiry, type InquiryRecordInput } from "@/server/leads/record-inquiry";
import { getListingService } from "@/server/listings/listing-service";
import { clientIp, hashIp } from "@/server/security/ip";
import { issueFormToken, getSigningSecret, verifyFormToken } from "@/server/security/form-token";
import { createMemoryRateLimiter } from "@/server/security/rate-limit";

export type InquiryFormState =
  | { status: "idle"; token: string }
  | { status: "error"; token: string; errors: FieldErrors; values: Record<string, string> }
  | { status: "success"; token: string; kind: InquiryKind };

const ipLimiter = createMemoryRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
const emailLimiter = createMemoryRateLimiter({ limit: 10, windowMs: 24 * 60 * 60 * 1000 });

const KINDS: readonly InquiryKind[] = ["contact", "property_info", "question", "showing", "consultation"];

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

export async function submitInquiry(_prev: InquiryFormState, formData: FormData): Promise<InquiryFormState> {
  const now = new Date();
  const secret = getSigningSecret(getEnv());
  const newToken = () => issueFormToken(secret, new Date());

  // 1. Read the fields. Token and honeypot are never echoed back.
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && key !== "token" && key !== "website" && !key.startsWith("$ACTION")) {
      values[key] = value;
    }
  }
  const rawKind = text(formData, "kind");
  const kind = KINDS.find((k) => k === rawKind) ?? "contact";
  const fail = (errors: FieldErrors): InquiryFormState => ({ status: "error", token: newToken(), errors, values });
  const fakeSuccess = (): InquiryFormState => ({ status: "success", token: newToken(), kind });

  // 2. Honeypot.
  if (text(formData, "website").trim() !== "") return fakeSuccess();

  // 3. Token.
  const check = verifyFormToken(text(formData, "token"), secret, now);
  if (!check.ok) {
    if (check.reason === "too_fast") return fakeSuccess();
    return fail({ form: "This form has expired. Please submit it again." });
  }

  // 4. Rate limits.
  const ipHash = hashIp(clientIp(await headers()), secret);
  const nowMs = now.getTime();
  const emailRaw = text(formData, "email").trim();
  const ipHit = ipLimiter.hit(`ip:${ipHash ?? "unknown"}`, nowMs);
  const emailHit = emailRaw ? emailLimiter.hit(`email:${normalizeEmail(emailRaw)}`, nowMs) : { allowed: true };
  if (!ipHit.allowed || !emailHit.allowed) {
    return fail({ form: "Too many requests. Please wait a few minutes and try again." });
  }

  // 5. Validate.
  const validated = validateInquiry(values, now);
  if (!validated.ok) return fail(validated.errors);
  const inquiry = validated.value;

  try {
    // 6. Listing snapshot comes from the server lookup only.
    let listing: InquiryRecordInput["listing"] = null;
    if (inquiry.listingId) {
      const found = await getListingService().getById(inquiry.listingId);
      listing = found
        ? {
            providerKey: found.ref.providerKey,
            listingId: found.ref.listingId,
            found: true,
            snapshot: {
              mlsId: found.mlsId,
              line1: found.address.displayAddress ? found.address.line1 : null,
              city: found.address.city,
              postalCode: found.address.postalCode,
              price: found.price,
            },
          }
        : { providerKey: "unknown", listingId: inquiry.listingId, found: false, snapshot: null };
    }

    // 7. Record.
    await recordInquiry(getDb(), { ...inquiry, submissionToken: check.nonce, ipHash, listing });
  } catch (err) {
    console.error("Inquiry submission failed", err instanceof Error ? err.name : "unknown error");
    return fail({ form: "We couldn't send your message. Please try again in a moment." });
  }

  // 8. Notifications run after the response; failures never reach the visitor.
  try {
    after(async () => {
      try {
        await runOutboxNow();
      } catch (err) {
        console.error("Outbox run failed", err instanceof Error ? err.name : "unknown error");
      }
    });
  } catch (err) {
    console.error("Could not schedule outbox run", err instanceof Error ? err.name : "unknown error");
  }

  // 9. New token so the form can be reused.
  return { status: "success", token: newToken(), kind: inquiry.kind };
}
