"use client";

import { useActionState } from "react";
import { requestManageLinkAction, type ManageLinkState } from "@/app/alerts/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export const MANAGE_LINK_SENT = "If that email has saved searches, we've sent a link to manage them.";

export function ManageLinkForm({ initialToken }: { initialToken: string }) {
  const [state, formAction, pending] = useActionState<ManageLinkState, FormData>(requestManageLinkAction, {
    status: "idle",
    token: initialToken,
  });

  if (state.status === "sent") {
    return (
      <p role="status" className="text-lg font-semibold text-navy-900">
        {MANAGE_LINK_SENT}
      </p>
    );
  }

  return (
    <form action={formAction} className="relative max-w-md space-y-4" noValidate>
      <input type="hidden" name="token" value={state.token} />
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.status === "error" ? state.email : ""}
        aria-invalid={state.status === "error" ? true : undefined}
        aria-describedby={state.status === "error" ? "manage-link-error" : undefined}
      />
      {state.status === "error" && (
        <p id="manage-link-error" role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Email me a link
      </Button>
    </form>
  );
}
