// Pure module: the contract every listing data source implements.
// UI code never imports this; it calls the listing service.
import type { Listing, ListingMedia, ListingStatus } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SearchResult } from "@/domain/search";

export type ProviderCapabilities = {
  kind: "api" | "widget";
  supportsMapSearch: boolean;
  supportsFeatured: boolean;
  supportsStatusLookup: boolean;
  supportsSavedSearchSync: boolean;
  maxPageSize?: number;
};

export interface PropertyDataProvider {
  readonly key: string;
  readonly capabilities: ProviderCapabilities;
  searchProperties(criteria: SearchCriteria): Promise<SearchResult>;
  getPropertyById(id: string): Promise<Listing | null>;
  getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]>;
  getPropertyImages(id: string): Promise<ListingMedia[]>;
  getListingStatus(id: string): Promise<ListingStatus>;
  getAvailableFilters(): Promise<FilterOptions>;
}

export class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedError";
  }
}
