import { featuredMarkets } from "@/config/markets";
import type { Listing, ListingMedia, ListingStatus } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SearchResult } from "@/domain/search";
import { NotImplementedError, type PropertyDataProvider, type ProviderCapabilities } from "../provider";

/** Development provider over fictional in-memory listings. Phase 2 adds search and Postgres storage. */
export class MockPropertyProvider implements PropertyDataProvider {
  readonly key = "mock";
  readonly capabilities: ProviderCapabilities = {
    kind: "api",
    supportsMapSearch: true,
    supportsFeatured: true,
    supportsStatusLookup: true,
    supportsSavedSearchSync: false,
  };

  private readonly byId: Map<string, Listing>;

  constructor(private readonly listings: Listing[]) {
    this.byId = new Map(listings.map((l) => [l.ref.listingId, l]));
  }

  async searchProperties(criteria: SearchCriteria): Promise<SearchResult> {
    void criteria;
    throw new NotImplementedError("Mock search arrives in Phase 2.");
  }

  async getPropertyById(id: string): Promise<Listing | null> {
    return this.byId.get(id) ?? null;
  }

  async getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]> {
    const limit = opts?.limit ?? 6;
    const out: Listing[] = [];
    for (const market of featuredMarkets()) {
      const first = this.listings.find((l) => l.address.city === market.name && l.status === "active");
      if (first) out.push(first);
      if (out.length >= limit) break;
    }
    return out;
  }

  async getPropertyImages(id: string): Promise<ListingMedia[]> {
    return this.byId.get(id)?.media ?? [];
  }

  async getListingStatus(id: string): Promise<ListingStatus> {
    return this.byId.get(id)?.status ?? "unknown";
  }

  async getAvailableFilters(): Promise<FilterOptions> {
    throw new NotImplementedError("Mock filters arrive in Phase 2.");
  }
}
