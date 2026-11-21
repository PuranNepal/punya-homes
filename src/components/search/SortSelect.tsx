"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { SortOption } from "@/domain/search";
import { toQueryString, type ParsedSearch } from "@/domain/search-params";

export const SORT_LABELS: Record<SortOption, string> = {
  newest: "Newest listings",
  price_asc: "Lowest price",
  price_desc: "Highest price",
  sqft_desc: "Largest square footage",
};

export function SortSelect({ parsed }: { parsed: ParsedSearch }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onChange(sort: SortOption) {
    const next: ParsedSearch = { ...parsed, criteria: { ...parsed.criteria, sort, page: 1 } };
    const qs = toQueryString(next);
    startTransition(() => router.replace(qs ? `/search?${qs}` : "/search", { scroll: false }));
  }

  return (
    <label className="flex items-center gap-2 text-sm font-medium">
      <span>Sort by</span>
      <select
        value={parsed.criteria.sort ?? "newest"}
        onChange={(e) => onChange(e.target.value as SortOption)}
        aria-busy={pending}
        className="min-h-11 rounded-lg border border-border bg-white px-3"
      >
        {(Object.keys(SORT_LABELS) as SortOption[]).map((s) => (
          <option key={s} value={s}>
            {SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </label>
  );
}
