"use client";

import { useActionState } from "react";
import { manageAccount, type AccountState } from "@/app/alerts/actions";
import { Button } from "@/components/ui/Button";
import { InvalidLinkMessage } from "./InvalidLinkMessage";

export const DELETE_COPY =
  "We've received your request to delete your information. You won't receive any more alerts, and Punya's team will complete the request.";

/** Unsubscribe-from-all and delete-my-information, each a POST from a button. */
export function AccountActions({ token, unsubscribed }: { token: string; unsubscribed: boolean }) {
  const [state, formAction, pending] = useActionState<AccountState, FormData>(manageAccount, { status: "idle" });

  if (state.status === "deleted") {
    return (
      <p role="status" className="text-lg font-semibold text-navy-900">
        {DELETE_COPY}
      </p>
    );
  }
  if (state.status === "invalid") return <InvalidLinkMessage />;

  return (
    <div className="space-y-8">
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          Something went wrong. Please try again in a moment.
        </p>
      )}
      <section aria-labelledby="unsubscribe-all-heading" className="space-y-3">
        <h2 id="unsubscribe-all-heading" className="text-xl font-semibold">
          Stop all alerts
        </h2>
        {state.status === "unsubscribed" || unsubscribed ? (
          <p role="status" className="font-semibold text-navy-900">
            You&apos;ve been unsubscribed from all home alerts.
          </p>
        ) : (
          <form action={formAction}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="op" value="unsubscribe_all" />
            <Button type="submit" variant="secondary" disabled={pending}>
              Unsubscribe from all alerts
            </Button>
          </form>
        )}
      </section>
      <section aria-labelledby="delete-heading" className="space-y-3">
        <h2 id="delete-heading" className="text-xl font-semibold">
          Delete my information
        </h2>
        <p>Ask Punya&apos;s team to delete your name, email, and saved searches. All alerts stop right away.</p>
        <form action={formAction} className="space-y-3">
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="op" value="delete" />
          <label className="flex items-start gap-2">
            <input type="checkbox" name="confirmDelete" required className="mt-1 size-4" />
            <span>I understand this can&apos;t be undone</span>
          </label>
          {state.status === "needs_confirm" && (
            <p role="alert" className="text-red-700">
              Please tick the box to confirm.
            </p>
          )}
          <Button type="submit" disabled={pending}>
            Delete my information
          </Button>
        </form>
      </section>
    </div>
  );
}
