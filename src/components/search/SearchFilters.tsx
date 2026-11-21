"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { FilterOptions, SearchCriteria } from "@/domain/search";
import { toQueryString, type ParsedSearch } from "@/domain/search-params";
import { FilterControls } from "./FilterControls";
import { activeFilterCount, applyPatch, searchHref } from "./filter-model";

type Props = { parsed: ParsedSearch; options: FilterOptions; locationSuggestions: string[] };

/**
 * Desktop filters: every change is applied to the URL immediately (text inputs after a short pause).
 * The panel stays mounted across its own navigations (so focus, typing, and "More filters" survive)
 * and re-syncs only when the URL changes from outside, e.g. the Back button or a city link.
 */
export function SearchFilters({ parsed, options, locationSuggestions }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const incoming = toQueryString(parsed);

  const [criteria, setCriteria] = useState<SearchCriteria>(parsed.criteria);
  const [seenQuery, setSeenQuery] = useState(incoming);
  const [ownQuery, setOwnQuery] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  // URL changed: if it was not our own push, adopt it and reset the controls.
  if (incoming !== seenQuery) {
    setSeenQuery(incoming);
    if (incoming !== ownQuery) {
      setCriteria(parsed.criteria);
      setResetKey((k) => k + 1);
    }
  }

  function navigate(next: SearchCriteria) {
    setCriteria(next);
    const target: ParsedSearch = { ...parsed, criteria: next };
    setOwnQuery(toQueryString(target));
    startTransition(() => router.push(searchHref(target), { scroll: false }));
  }

  return (
    <section aria-label="Search filters" aria-busy={pending} className="rounded-[var(--radius-card)] bg-surface-muted p-5">
      <FilterControls
        key={resetKey}
        value={criteria}
        onChange={(patch) => navigate(applyPatch(criteria, patch))}
        options={options}
        locationSuggestions={locationSuggestions}
      />
      {activeFilterCount(criteria) > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => navigate({})}
            className="min-h-11 text-sm font-semibold text-navy-900 underline underline-offset-4"
          >
            Clear all
          </button>
        </div>
      )}
    </section>
  );
}
