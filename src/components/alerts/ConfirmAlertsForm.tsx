"use client";

import Link from "next/link";
import { useActionState } from "react";
import { confirmAlerts, type ConfirmState } from "@/app/alerts/actions";
import { Button } from "@/components/ui/Button";

export function ConfirmAlertsForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<ConfirmState, FormData>(confirmAlerts, { status: "idle" });

  if (state.status === "confirmed") {
    return (
      <div role="status" className="space-y-4">
        <p className="text-xl font-semibold text-navy-900">Your alerts are on.</p>
        <Link href={state.managePath} className="underline underline-offset-4">
          Manage your alerts
        </Link>
      </div>
    );
  }
  if (state.status === "invalid") {
    return (
      <div role="alert" className="space-y-4">
        <p>This link is no longer valid.</p>
        <Link href="/alerts/manage" className="underline underline-offset-4">
          Request a new link
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          We couldn&apos;t turn on your alerts. Please try again in a moment.
        </p>
      )}
      <Button type="submit" disabled={pending} size="lg">
        Confirm alerts
      </Button>
    </form>
  );
}
