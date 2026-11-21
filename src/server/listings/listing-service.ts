import "server-only";
import type { Listing } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SearchResult } from "@/domain/search";
import { getEnv, type AppEnv } from "@/server/config/env";
import { getPropertyDataProvider } from "./factory";
import type { PropertyDataProvider } from "./provider";

export type ListingService = {
  getFeatured(limit?: number): Promise<Listing[]>;
  getById(id: string): Promise<Listing | null>;
  search(criteria: SearchCriteria): Promise<SearchResult>;
  getAvailableFilters(): Promise<FilterOptions>;
};

/**
 * The only way the UI reads listings. Applies cross-provider rules:
 * demo listings never leave the service in production.
 */
export function createListingService(provider: PropertyDataProvider, env: AppEnv): ListingService {
  const allowed = (l: Listing) => !(l.isDemo && env.APP_MODE === "production");
  return {
    async getFeatured(limit = 6) {
      return (await provider.getFeaturedProperties({ limit })).filter(allowed);
    },
    async getById(id) {
      const listing = await provider.getPropertyById(id);
      return listing && allowed(listing) ? listing : null;
    },
    async search(criteria) {
      const result = await provider.searchProperties(criteria);
      const listings = result.listings.filter(allowed);
      if (listings.length === result.listings.length) return result;
      // Demo listings were removed (production + mock): the provider's total is not trustworthy.
      return { ...result, listings, total: listings.length };
    },
    async getAvailableFilters() {
      return provider.getAvailableFilters();
    },
  };
}

let cached: ListingService | undefined;

export function getListingService(): ListingService {
  cached ??= createListingService(getPropertyDataProvider(getEnv()), getEnv());
  return cached;
}
