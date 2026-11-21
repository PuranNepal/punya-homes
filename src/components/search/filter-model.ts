import type { SearchCriteria } from "@/domain/search";
import { toQueryString, type ParsedSearch } from "@/domain/search-params";

/** Keys that count as filters (not sort/page/pageSize). */
const NON_FILTER_KEYS = new Set(["sort", "page", "pageSize"]);

/** Merges a change into criteria: drops empty values and resets to page 1. */
export function applyPatch(criteria: SearchCriteria, patch: Partial<SearchCriteria>): SearchCriteria {
  const next: Record<string, unknown> = { ...criteria, ...patch, page: 1 };
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === "" || value === false || (Array.isArray(value) && value.length === 0)) {
      delete next[key];
    }
  }
  return next as SearchCriteria;
}

export function activeFilterCount(criteria: SearchCriteria): number {
  return Object.entries(criteria).filter(([key, value]) => !NON_FILTER_KEYS.has(key) && value !== undefined).length;
}

export function searchHref(parsed: ParsedSearch): string {
  const qs = toQueryString(parsed);
  return qs ? `/search?${qs}` : "/search";
}

/** "" → undefined, otherwise a finite number. */
export function toNumber(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}
