"use client";

import { useActionState } from "react";
import type { SignInState } from "@/app/admin/sign-in/actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export const SIGN_IN_SENT = "If that email is allowed to sign in, we've sent a sign-in link. It expires in 15 minutes.";

export function SignInForm({ action }: { action: (prev: SignInState, formData: FormData) => Promise<SignInState> }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(action, { status: "idle" });

  if (state.status === "sent") {
    return (
      <p role="status" className="text-lg font-semibold text-navy-900">
        {SIGN_IN_SENT}
      </p>
    );
  }

  return (
    <form action={formAction} className="max-w-md space-y-4" noValidate>
      <Input label="Email" name="email" type="email" autoComplete="email" required />
      <Button type="submit" disabled={pending}>
        Send sign-in link
      </Button>
    </form>
  );
}
