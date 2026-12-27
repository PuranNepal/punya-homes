"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";

export type NoteFormState = { status: "idle" } | { status: "saved" } | { status: "error"; error: string };

const IDLE: NoteFormState = { status: "idle" };

type Props = {
  /** The server action that saves the note (lead notes and showing notes use different ones). */
  action: (prev: NoteFormState, formData: FormData) => Promise<NoteFormState>;
  /** Name and value of the hidden field that tells the action what the note belongs to. */
  targetName: string;
  targetId: string;
};

export function NoteForm({ action: saveNote, targetName, targetId }: Props) {
  const [state, action, pending] = useActionState(saveNote, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);
  const error = state.status === "error" ? state.error : null;
  return (
    <form ref={formRef} action={action} className="space-y-2">
      <input type="hidden" name={targetName} value={targetId} />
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
