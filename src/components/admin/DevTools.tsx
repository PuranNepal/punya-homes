"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";

type State = { message: string };
type Tool = { label: string; action: () => Promise<State> };

function DevTool({ tool }: { tool: Tool }) {
  const [state, formAction, pending] = useActionState<State | null, FormData>(() => tool.action(), null);
  return (
    <li className="flex flex-wrap items-center gap-4">
      <form action={formAction}>
        <Button type="submit" disabled={pending}>
          {tool.label}
        </Button>
      </form>
      {state && <p role="status">{state.message}</p>}
    </li>
  );
}

export function DevTools({ tools }: { tools: Tool[] }) {
  return (
    <ul className="mt-6 space-y-4">
      {tools.map((t) => (
        <DevTool key={t.label} tool={t} />
      ))}
    </ul>
  );
}
