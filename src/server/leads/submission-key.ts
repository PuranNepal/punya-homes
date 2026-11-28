// Pure module (no `server-only`) so integration tests can import it.
import { createHash } from "node:crypto";
import type { ValidatedInquiry } from "@/domain/inquiry";

/**
 * Idempotency key stored in Inquiry.submissionToken: the form token's nonce plus a hash of what was
 * submitted. A true double submit (same token, same content) dedupes; a different inquiry that reuses
 * a token (a stale page token, say) is still stored instead of being silently dropped.
 */
export function submissionKey(nonce: string, inquiry: ValidatedInquiry): string {
  const content = JSON.stringify([
    inquiry.kind,
    inquiry.listingId,
    inquiry.emailNormalized,
    inquiry.phoneNormalized,
    inquiry.message,
    inquiry.showing?.preferredDate ?? null,
    inquiry.showing?.preferredTime ?? null,
    inquiry.preferences ?? null,
    inquiry.savedListingIds ? [...inquiry.savedListingIds].sort() : null,
  ]);
  return `${nonce}.${createHash("sha256").update(content).digest("base64url")}`;
}
