// Pure module: shared by confirmation (baseline) and the alerts job.
import { MARKETS } from "@/config/markets";
import type { SearchCriteria, SearchResult } from "@/domain/search";
import { parseSearchParams } from "@/domain/search-params";

export type SearchFn = (criteria: SearchCriteria) => Promise<SearchResult>;

/** Ids of the newest homes matching a saved (canonical) query, up to `limit`. */
export async function matchingListingIds(search: SearchFn, query: string, limit = 200): Promise<string[]> {
  const { criteria } = parseSearchParams(Object.fromEntries(new URLSearchParams(query)), MARKETS);
  const result = await search({ ...criteria, sort: "newest", page: 1, pageSize: limit });
  return result.listings.map((l) => l.ref.listingId);
}
