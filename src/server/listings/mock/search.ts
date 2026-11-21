import type { Market } from "@/config/markets";
import { PROPERTY_TYPES, type Listing } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SortOption } from "@/domain/search";
import { STATUS_OPTIONS } from "@/domain/search-params";

const DEFAULT_STATUSES = ["active"] as const;

const totalBaths = (l: Listing): number | undefined =>
  l.bathsFull === undefined && l.bathsHalf === undefined
    ? undefined
    : (l.bathsFull ?? 0) + 0.5 * (l.bathsHalf ?? 0);

/** value must exist and be ≥ min (when min is set). */
const atLeast = (value: number | undefined, min: number | undefined) =>
  min === undefined || (value !== undefined && value >= min);
/** value must exist and be ≤ max (when max is set). */
const atMost = (value: number | undefined, max: number | undefined) =>
  max === undefined || (value !== undefined && value <= max);

/** "Franklin, TN" / "franklin tennessee" → "franklin": people often type the state. */
function normalizeLocation(q: string): string {
  return q
    .toLowerCase()
    .replace(/,?\s*\b(tn|tennessee)\.?$/, "")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchesLocation(l: Listing, q: string): boolean {
  const needle = normalizeLocation(q);
  if (!needle) return true;
  const haystack = [
    l.address.city,
    l.address.postalCode,
    l.neighborhood,
    l.address.displayAddress ? l.address.line1 : undefined,
  ];
  return haystack.some((h) => h?.toLowerCase().includes(needle));
}

/** In-memory filter used by the mock provider. Semantics are documented in the Phase 2 plan, Task 4. */
export function matchesCriteria(l: Listing, c: SearchCriteria, markets: Market[]): boolean {
  if (c.q && !matchesLocation(l, c.q)) return false;
  if (c.city) {
    const market = markets.find((m) => m.slug === c.city);
    if (!market || l.address.city !== market.name) return false;
  }
  if (c.postalCode && l.address.postalCode !== c.postalCode) return false;
  if (c.neighborhood && l.neighborhood?.toLowerCase() !== c.neighborhood.toLowerCase()) return false;

  const price = l.price ?? undefined;
  if (!atLeast(price, c.minPrice) || !atMost(price, c.maxPrice)) return false;
  if (!atLeast(l.beds, c.minBeds) || !atLeast(totalBaths(l), c.minBaths)) return false;
  if (c.propertyTypes?.length && !c.propertyTypes.includes(l.propertyType)) return false;
  if (!atLeast(l.sqft, c.minSqft) || !atMost(l.sqft, c.maxSqft)) return false;
  if (!atLeast(l.lotSizeAcres, c.minLotAcres)) return false;
  if (!atLeast(l.yearBuilt, c.minYearBuilt) || !atMost(l.yearBuilt, c.maxYearBuilt)) return false;
  if (!atLeast(l.garageSpaces, c.minGarage)) return false;
  if (c.newConstruction && l.newConstruction !== true) return false;
  // No HOA counts as $0, so it passes any maximum.
  if (!atMost(l.hoaFeeMonthly ?? 0, c.maxHoa)) return false;
  if (!atMost(l.daysOnMarket, c.maxDaysOnMarket)) return false;

  const statuses: readonly string[] = c.statuses?.length ? c.statuses : DEFAULT_STATUSES;
  return statuses.includes(l.status);
}

/** Orders values with undefined always last. */
function compareMaybe(a: number | undefined, b: number | undefined, dir: 1 | -1): number {
  if (a === undefined && b === undefined) return 0;
  if (a === undefined) return 1;
  if (b === undefined) return -1;
  return (a - b) * dir;
}

/** Stable sort; ties broken by MLS id ascending. Does not mutate the input. */
export function sortListings(listings: Listing[], sort: SortOption): Listing[] {
  const key = (l: Listing): [number | undefined, 1 | -1] => {
    switch (sort) {
      case "price_asc":
        return [l.price ?? undefined, 1];
      case "price_desc":
        return [l.price ?? undefined, -1];
      case "sqft_desc":
        return [l.sqft, -1];
      case "newest":
        return [l.timestamps.listedAt ? Date.parse(l.timestamps.listedAt) : undefined, -1];
    }
  };
  return [...listings].sort((a, b) => {
    const [va, dir] = key(a);
    const [vb] = key(b);
    return compareMaybe(va, vb, dir) || (a.mlsId ?? a.ref.listingId).localeCompare(b.mlsId ?? b.ref.listingId);
  });
}

/** One page of items. A page past the end is clamped to the last page. */
export function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalPages = Math.ceil(items.length / pageSize);
  const current = Math.min(Math.max(1, page), Math.max(1, totalPages));
  return {
    items: items.slice((current - 1) * pageSize, current * pageSize),
    page: current,
    totalPages,
  };
}

/** The mock supports every filter in the spec. */
export function buildFilterOptions(markets: Market[], listings: Listing[] = []): FilterOptions {
  return {
    neighborhoods: [...new Set(listings.map((l) => l.neighborhood).filter((n): n is string => Boolean(n)))].sort(),
    cities: markets.map((m) => ({ slug: m.slug, name: m.name })),
    propertyTypes: [...PROPERTY_TYPES],
    statuses: [...STATUS_OPTIONS],
    supports: {
      neighborhood: true,
      address: true,
      lotSize: true,
      yearBuilt: true,
      garage: true,
      newConstruction: true,
      hoa: true,
      daysOnMarket: true,
    },
  };
}
