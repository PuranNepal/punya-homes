"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ParsedSearch, SearchView } from "@/domain/search-params";
import { cn } from "@/lib/cn";
import { searchHref } from "./filter-model";

export function ViewToggle({ parsed }: { parsed: ParsedSearch }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  function show(view: SearchView) {
    startTransition(() => router.replace(searchHref({ ...parsed, view }), { scroll: false }));
  }

  return (
    <div role="group" aria-label="Results view" className="inline-flex rounded-full border border-border p-1">
      {(["list", "map"] as const).map((view) => (
        <button
          key={view}
          type="button"
          aria-pressed={parsed.view === view}
          onClick={() => show(view)}
          className={cn(
            "min-h-10 rounded-full px-4 text-sm font-semibold",
            parsed.view === view ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-surface-muted",
          )}
        >
          {view === "list" ? "List" : "Map"}
        </button>
      ))}
    </div>
  );
}
