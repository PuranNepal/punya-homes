/** Provider-agnostic listing model. Every data source maps into these types; the UI sees nothing else. */
export type ListingStatus = "active" | "pending" | "under_contract" | "closed" | "withdrawn" | "unknown";
export type PropertyType = "single_family" | "townhome" | "condo" | "multi_family" | "land";

export const PROPERTY_TYPES: PropertyType[] = ["single_family", "townhome", "condo", "multi_family", "land"];

export type ListingRef = { providerKey: string; listingId: string };

export type ListingMedia = { url: string; alt: string; order: number; kind: "photo" | "illustration" };

export type Listing = {
  ref: ListingRef;
  /** True for fictional demo data. The UI must label it everywhere it renders. */
  isDemo: boolean;
  mlsId: string | null;
  status: ListingStatus;
  price: number | null;
  propertyType: PropertyType;
  address: {
    line1: string;
    city: string;
    state: "TN";
    postalCode: string;
    county?: string;
    /** Sellers may withhold the street address from IDX display. */
    displayAddress: boolean;
  };
  neighborhood?: string;
  geo?: { lat: number; lng: number; precision: "exact" | "approximate" };
  beds?: number;
  bathsFull?: number;
  bathsHalf?: number;
  sqft?: number;
  lotSizeAcres?: number;
  yearBuilt?: number;
  newConstruction?: boolean;
  garageSpaces?: number;
  hoaFeeMonthly?: number;
  taxAnnual?: number;
  daysOnMarket?: number;
  description?: string;
  interiorFeatures?: string[];
  exteriorFeatures?: string[];
  parking?: string[];
  heatingCooling?: string[];
  schools?: { name: string; level: "elementary" | "middle" | "high" }[];
  media: ListingMedia[];
  attribution: {
    sourceName: string;
    listingOfficeName?: string;
    listingAgentName?: string;
    disclaimerKey?: string;
  };
  timestamps: { listedAt?: string; modifiedAt?: string; retrievedAt: string };
};
