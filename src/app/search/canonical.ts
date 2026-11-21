import { encodeParam, toQueryString, type ParsedSearch, type RawParams } from "@/domain/search-params";

/** The incoming query string, re-encoded the same way as canonical URLs (order preserved). */
function rawQueryString(raw: RawParams): string {
  return Object.entries(raw)
    .flatMap(([key, value]) => (Array.isArray(value) ? value : [value]).map((v) => [key, v ?? ""] as const))
    .map(([key, v]) => `${key}=${encodeParam(v)}`)
    .join("&");
}

/**
 * Where to redirect so the address bar always shows the canonical search URL
 * (invalid/blank params removed, canonical order, page clamped). Null when no redirect is needed.
 */
export function resolveSearchRedirect(
  raw: RawParams,
  parsed: ParsedSearch,
  totalPages: number | null,
): string | null {
  let page = parsed.criteria.page ?? 1;
  if (totalPages !== null) page = totalPages === 0 ? 1 : Math.min(page, totalPages);
  const canonical = toQueryString({ ...parsed, criteria: { ...parsed.criteria, page } });
  if (canonical === rawQueryString(raw)) return null;
  return canonical ? `/search?${canonical}` : "/search";
}
