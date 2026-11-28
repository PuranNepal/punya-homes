"use client";

import Link from "next/link";
import { useActionState } from "react";
import { unsubscribeSearch, type UnsubscribeState } from "@/app/alerts/actions";
import { Button } from "@/components/ui/Button";
import { InvalidLinkMessage } from "./InvalidLinkMessage";

export function UnsubscribeForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<UnsubscribeState, FormData>(unsubscribeSearch, { status: "idle" });

  if (state.status === "done") {
    return (
      <div role="status" className="space-y-4">
        <p className="text-xl font-semibold text-navy-900">You&apos;ve been unsubscribed from &quot;{state.searchName}&quot;.</p>
        <Link href={state.managePath} className="underline underline-offset-4">
          Manage your other alerts
        </Link>
      </div>
    );
  }
  if (state.status === "invalid") return <InvalidLinkMessage />;

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      {state.status === "error" && (
        <p role="alert" className="text-red-700">
          We couldn&apos;t unsubscribe you. Please try again in a moment.
        </p>
      )}
      <Button type="submit" disabled={pending} size="lg">
        Unsubscribe
      </Button>
    </form>
  );
}
