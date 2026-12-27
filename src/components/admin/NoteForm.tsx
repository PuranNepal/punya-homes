"use client";

import { useActionState, useEffect, useRef } from "react";
import { addNoteAction, type LeadFormState } from "@/app/admin/(protected)/leads/[id]/actions";
import { Button } from "@/components/ui/Button";

const IDLE: LeadFormState = { status: "idle" };

export function NoteForm({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState(addNoteAction, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);
  const error = state.status === "error" ? state.error : null;
  return (
    <form ref={formRef} action={action} className="space-y-2">
      <input type="hidden" name="leadId" value={leadId} />
      <label htmlFor="note-body" className="text-sm font-medium text-charcoal">
        Add a note
      </label>
      <textarea
        id="note-body"
        name="body"
        rows={3}
        maxLength={2000}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "note-error" : undefined}
        className="w-full rounded-lg border border-border bg-white px-3 py-2 text-charcoal aria-[invalid=true]:border-red-700"
      />
      {error && (
        <p id="note-error" role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        Save note
      </Button>
    </form>
  );
}
