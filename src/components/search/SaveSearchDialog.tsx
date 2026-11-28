"use client";

import { useActionState, useCallback, useId, useRef, useState } from "react";
import { submitSaveSearch, type SaveSearchState } from "@/app/search/save-search-actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { useModalDialog } from "@/lib/use-modal-dialog";

type Props = { query: string; defaultName: string; initialToken: string };

const FREQUENCY_OPTIONS = [
  { value: "instant", label: "As soon as new homes match" },
  { value: "daily", label: "Once a day" },
  { value: "weekly", label: "Once a week" },
];

function Form({ query, defaultName, initialToken, onDone }: Props & { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<SaveSearchState, FormData>(submitSaveSearch, {
    status: "idle",
    token: initialToken,
  });
  const values = state.status === "error" ? state.values : {};
  const errors = state.status === "error" ? state.errors : {};
  const consentErrorId = useId();
  const summaryErrors = Object.values(errors).filter(Boolean);

  if (state.status === "success") {
    return (
      <div className="space-y-6">
        <p role="status" className="text-lg">
          Check your email to confirm your alerts. We sent a link to {state.maskedEmail}.
        </p>
        <Button onClick={onDone}>Done</Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {summaryErrors.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <ul className="list-disc pl-5">
            {summaryErrors.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <input type="hidden" name="token" value={state.token} />
      <input type="hidden" name="query" value={query} />
      <div aria-hidden="true" className="absolute -left-[9999px]">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <Input label="Search name" name="searchName" maxLength={80} defaultValue={values.searchName ?? defaultName} />
      <Input label="Name" name="name" autoComplete="name" required defaultValue={values.name ?? ""} aria-invalid={errors.name ? true : undefined} />
      <Input
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={values.email ?? ""}
        aria-invalid={errors.email ? true : undefined}
      />
      <Select label="How often" name="frequency" options={FREQUENCY_OPTIONS} defaultValue={values.frequency ?? "daily"} />
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="alertsConsent"
          className="mt-1 h-5 w-5 accent-navy-900"
          defaultChecked={values.alertsConsent === "on"}
          aria-invalid={errors.consent ? true : undefined}
          aria-describedby={errors.consent ? consentErrorId : undefined}
        />
        <span>Email me when new homes match this search</span>
      </label>
      {errors.consent && (
        <p id={consentErrorId} className="text-sm text-red-700">
          {errors.consent}
        </p>
      )}
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="marketingConsent" className="mt-1 h-5 w-5 accent-navy-900" defaultChecked={values.marketingConsent === "on"} />
        <span>Also email me occasional Middle Tennessee market updates (optional)</span>
      </label>
      {/* requires broker/legal review */}
      <p className="text-xs text-charcoal/80">
        We&apos;ll email you a link to confirm. Nothing is sent until you confirm, and every alert has a link to change or stop
        it. See our{" "}
        <a href="/privacy" className="underline">
          Privacy Policy
        </a>
        .
      </p>
      <Button type="submit" disabled={pending}>
        Save search
      </Button>
    </form>
  );
}

/** "Save this search" button and its dialog. No account: alerts start only after an email confirmation. */
export function SaveSearchDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    openerRef.current?.focus();
  }, []);
  useModalDialog(open, dialogRef, close);

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-navy-900 px-5 text-sm font-semibold text-navy-900 hover:bg-surface-muted"
      >
        Save this search
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/40 sm:items-center">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-full w-full overflow-y-auto rounded-t-2xl bg-white p-6 sm:max-w-lg sm:rounded-2xl"
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-2xl font-semibold">
                Get alerts for this search
              </h2>
              <button type="button" onClick={close} aria-label="Close" className="min-h-11 min-w-11 text-2xl">
                ×
              </button>
            </div>
            <Form {...props} onDone={close} />
          </div>
        </div>
      )}
    </>
  );
}
