import "server-only";
import type { Listing } from "@/domain/listing";
import { getEnv, type AppEnv } from "@/server/config/env";
import { getPropertyDataProvider } from "./factory";
import type { PropertyDataProvider } from "./provider";

export type ListingService = {
  getFeatured(limit?: number): Promise<Listing[]>;
  getById(id: string): Promise<Listing | null>;
};

/**
 * The only way the UI reads listings. Applies cross-provider rules
 * (Phase 1: demo listings never leave the service in production).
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
  };
}

let cached: ListingService | undefined;

export function getListingService(): ListingService {
  cached ??= createListingService(getPropertyDataProvider(getEnv()), getEnv());
  return cached;
}
