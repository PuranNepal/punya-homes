"use server";

import { MARKETS } from "@/config/markets";
import { parseSearchParams } from "@/domain/search-params";
import { getListingService } from "@/server/listings/listing-service";

/** Number of homes a (staged) search would return. Input is re-parsed; nothing else is trusted. */
export async function countSearchResults(query: string): Promise<number> {
  const raw = Object.fromEntries(new URLSearchParams(String(query).slice(0, 2000)));
  const { criteria } = parseSearchParams(raw, MARKETS);
  const result = await getListingService().search({ ...criteria, page: 1, pageSize: 1 });
  return result.total;
}
