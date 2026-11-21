import { featuredMarkets } from "@/config/markets";
import type { Listing, ListingMedia, ListingStatus } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SearchResult } from "@/domain/search";
import { NotImplementedError, type PropertyDataProvider, type ProviderCapabilities } from "../provider";
import type { DemoListingSource } from "./demo-source";

/** Development provider over fictional demo listings (stored in Postgres, or in memory for tests). */
export class MockPropertyProvider implements PropertyDataProvider {
  readonly key = "mock";
  readonly capabilities: ProviderCapabilities = {
    kind: "api",
    supportsMapSearch: true,
    supportsFeatured: true,
    supportsStatusLookup: true,
    supportsSavedSearchSync: false,
  };

  constructor(private readonly source: DemoListingSource) {}

  private async findById(id: string): Promise<Listing | undefined> {
    return (await this.source.loadAll()).find((l) => l.ref.listingId === id);
  }

  async searchProperties(criteria: SearchCriteria): Promise<SearchResult> {
    void criteria;
    throw new NotImplementedError("Mock search arrives in Phase 2, Task 4.");
  }

  async getPropertyById(id: string): Promise<Listing | null> {
    return (await this.findById(id)) ?? null;
  }

  async getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]> {
    const listings = await this.source.loadAll();
    const limit = opts?.limit ?? 6;
    const out: Listing[] = [];
    for (const market of featuredMarkets()) {
      const first = listings.find((l) => l.address.city === market.name && l.status === "active");
      if (first) out.push(first);
      if (out.length >= limit) break;
    }
    return out;
  }

  async getPropertyImages(id: string): Promise<ListingMedia[]> {
    return (await this.findById(id))?.media ?? [];
  }

  async getListingStatus(id: string): Promise<ListingStatus> {
    return (await this.findById(id))?.status ?? "unknown";
  }

  async getAvailableFilters(): Promise<FilterOptions> {
    throw new NotImplementedError("Mock filters arrive in Phase 2, Task 4.");
  }
}
