"use server";

import { confirmSavedSearch } from "@/server/alerts/confirm";
import { matchingListingIds } from "@/server/alerts/matches";
import { signAlertToken } from "@/server/alerts/tokens";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getListingService } from "@/server/listings/listing-service";
import { getSigningSecret } from "@/server/security/form-token";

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
