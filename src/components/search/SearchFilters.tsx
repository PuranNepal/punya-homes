"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import type { FilterOptions, SearchCriteria } from "@/domain/search";
import type { ParsedSearch } from "@/domain/search-params";
import { FilterControls } from "./FilterControls";
import { activeFilterCount, applyPatch, searchHref } from "./filter-model";

type Props = { parsed: ParsedSearch; options: FilterOptions; locationSuggestions: string[] };

/**
 * Desktop filters: every change is applied to the URL immediately (text inputs after a short pause).
 * The parent keys this component by the canonical query so it re-syncs when the URL changes (Back button).
 */
export function SearchFilters({ parsed, options, locationSuggestions }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Latest criteria (state for the controls, ref so quick successive changes build on each other
  // before the URL catches up).
  const [criteria, setCriteria] = useState<SearchCriteria>(parsed.criteria);
  const latest = useRef<SearchCriteria>(parsed.criteria);

  function onChange(patch: Partial<SearchCriteria>) {
    latest.current = applyPatch(latest.current, patch);
    setCriteria(latest.current);
    const href = searchHref({ ...parsed, criteria: latest.current });
    startTransition(() => router.replace(href, { scroll: false }));
  }

  function clearAll() {
    latest.current = {};
    setCriteria({});
    startTransition(() => router.replace("/search", { scroll: false }));
  }

  return (
    <section aria-label="Search filters" aria-busy={pending} className="rounded-[var(--radius-card)] bg-surface-muted p-5">
      <FilterControls value={criteria} onChange={onChange} options={options} locationSuggestions={locationSuggestions} />
      {activeFilterCount(parsed.criteria) > 0 && (
        <div className="mt-4">
          <button type="button" onClick={clearAll} className="min-h-11 text-sm font-semibold text-navy-900 underline underline-offset-4">
            Clear all
          </button>
        </div>
      )}
    </section>
  );
}
