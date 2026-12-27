"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTaskAction, completeTaskAction, type LeadFormState } from "@/app/admin/(protected)/leads/[id]/actions";
import { Button } from "@/components/ui/Button";

export type TaskItem = { id: string; title: string; dueDate: string | null; completedAt: Date | null };

const IDLE: LeadFormState = { status: "idle" };
const INPUT = "min-h-11 rounded-lg border border-border bg-white px-3 text-charcoal aria-[invalid=true]:border-red-700";
const doneFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium" });

export function TaskList({ leadId, tasks }: { leadId: string; tasks: TaskItem[] }) {
  const [state, action, pending] = useActionState(addTaskAction, IDLE);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);
  const error = state.status === "error" ? state.error : null;
  return (
    <div className="space-y-4">
      <form ref={formRef} action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="leadId" value={leadId} />
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label htmlFor="task-title" className="text-sm font-medium text-charcoal">
            Follow-up task
          </label>
          <input
            id="task-title"
            name="title"
            maxLength={200}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "task-error" : undefined}
            className={INPUT}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="task-due" className="text-sm font-medium text-charcoal">
            Due date (optional)
          </label>
          <input id="task-due" name="dueDate" type="date" className={INPUT} />
        </div>
        <Button type="submit" disabled={pending}>
          Add task
        </Button>
        {error && (
          <p id="task-error" role="alert" className="basis-full text-sm text-red-700">
            {error}
          </p>
        )}
      </form>
      {tasks.length === 0 ? (
        <p className="text-charcoal">No follow-up tasks.</p>
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div>
                <p className={t.completedAt ? "text-gray-600 line-through" : "text-charcoal"}>{t.title}</p>
                <p className="text-xs text-gray-600">
                  {t.completedAt
                    ? `Done ${doneFmt.format(t.completedAt)}`
                    : t.dueDate
                      ? `Due ${t.dueDate}`
                      : "No due date"}
                </p>
              </div>
              {!t.completedAt && (
                <form action={completeTaskAction}>
                  <input type="hidden" name="leadId" value={leadId} />
                  <input type="hidden" name="taskId" value={t.id} />
                  <Button type="submit" variant="secondary">
                    Mark done<span className="sr-only">: {t.title}</span>
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
