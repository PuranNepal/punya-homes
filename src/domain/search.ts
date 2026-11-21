import type { Listing, ListingStatus, PropertyType } from "./listing";

export type SortOption = "newest" | "price_asc" | "price_desc" | "sqft_desc";

/** Search criteria (spec §5.6). Filled in and implemented in Phase 2. */
export type SearchCriteria = {
  q?: string;
  city?: string;
  postalCode?: string;
  neighborhood?: string;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  minBaths?: number;
  propertyTypes?: PropertyType[];
  minSqft?: number;
  maxSqft?: number;
  minLotAcres?: number;
  minYearBuilt?: number;
  maxYearBuilt?: number;
  minGarage?: number;
  newConstruction?: boolean;
  maxHoa?: number;
  statuses?: ListingStatus[];
  maxDaysOnMarket?: number;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
};

export type SearchResult = { listings: Listing[]; total: number; page: number; pageSize: number };

/** Which filters (and options) the active provider supports. Unsupported filters are hidden. */
export type FilterOptions = {
  cities: { slug: string; name: string }[];
  propertyTypes: PropertyType[];
  statuses: ListingStatus[];
  /** Neighborhood names for location suggestions (empty when the provider has none). */
  neighborhoods: string[];
  supports: {
    neighborhood: boolean;
    address: boolean;
    lotSize: boolean;
    yearBuilt: boolean;
    garage: boolean;
    newConstruction: boolean;
    hoa: boolean;
    daysOnMarket: boolean;
  };
};
