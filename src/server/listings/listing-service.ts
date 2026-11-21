import "server-only";
import { MARKETS } from "@/config/markets";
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
  getSimilar(listing: Listing, limit?: number): Promise<Listing[]>;
};

/**
 * The only way the UI reads listings. Applies cross-provider rules:
 * demo listings never leave the service in production.
 */
export function createListingService(provider: PropertyDataProvider, env: AppEnv): ListingService {
  const allowed = (l: Listing) => !(l.isDemo && env.APP_MODE === "production");
  const service: ListingService = {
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
    async getSimilar(listing, limit = 6) {
      const market = MARKETS.find((m) => m.name === listing.address.city);
      if (!market) return [];
      const base: SearchCriteria = { pageSize: 20 };
      if (listing.price !== null) {
        base.minPrice = Math.round(listing.price * 0.8);
        base.maxPrice = Math.round(listing.price * 1.2);
      }
      if (listing.beds != null && listing.beds >= 2) base.minBeds = listing.beds - 1;

      const seen = new Set<string>([listing.ref.listingId]);
      const results: Listing[] = [];
      const collect = (found: Listing[]) => {
        for (const l of found) {
          if (seen.has(l.ref.listingId)) continue;
          seen.add(l.ref.listingId);
          results.push(l);
        }
      };

      collect((await service.search({ ...base, city: market.slug, propertyTypes: [listing.propertyType] })).listings);
      if (results.length < limit) collect((await service.search({ ...base, city: market.slug })).listings);
      if (results.length < limit) {
        for (const other of MARKETS.filter((m) => m.county === market.county && m.slug !== market.slug)) {
          if (results.length >= limit) break;
          collect((await service.search({ ...base, city: other.slug })).listings);
        }
      }
      return results.slice(0, limit);
    },
  };
  return service;
}

let cached: ListingService | undefined;

export function getListingService(): ListingService {
  cached ??= createListingService(getPropertyDataProvider(getEnv()), getEnv());
  return cached;
}
