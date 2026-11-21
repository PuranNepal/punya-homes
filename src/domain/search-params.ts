import { z } from "zod";
import type { Market } from "@/config/markets";
import { PROPERTY_TYPES, type ListingStatus, type PropertyType } from "./listing";
import type { SearchCriteria, SortOption } from "./search";

export type SearchView = "list" | "map";
export type ParsedSearch = { criteria: SearchCriteria; view: SearchView };
export type RawParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 24;
export const SORT_OPTIONS: SortOption[] = ["newest", "price_asc", "price_desc", "sqft_desc"];
export const STATUS_OPTIONS: ListingStatus[] = ["active", "pending", "under_contract", "closed"];

const MAX_INT = 100_000_000;
const MAX_Q = 100;

const wholeNumber = z.coerce.number().int().min(0).max(MAX_INT);
const positiveDecimal = z.coerce.number().min(0).max(MAX_INT);

function first(raw: RawParams, key: string): string | undefined {
  const value = raw[key];
  const v = Array.isArray(value) ? value[0] : value;
  const trimmed = v?.trim();
  return trimmed ? trimmed : undefined;
}

function num(schema: z.ZodType<number>, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const result = schema.safeParse(value);
  return result.success ? result.data : undefined;
}

function list<T extends string>(value: string | undefined, allowed: readonly T[]): T[] | undefined {
  if (!value) return undefined;
  const wanted = new Set(value.split(",").map((s) => s.trim()));
  const kept = allowed.filter((a) => wanted.has(a));
  return kept.length > 0 ? kept : undefined;
}

function ordered(min: number | undefined, max: number | undefined): [number | undefined, number | undefined] {
  return min !== undefined && max !== undefined && min > max ? [max, min] : [min, max];
}

/** Parses Next.js searchParams into criteria. Invalid fields are dropped individually, never the whole search. */
export function parseSearchParams(raw: RawParams, markets: Market[]): ParsedSearch {
  const get = (key: string) => first(raw, key);
  const criteria: SearchCriteria = {};

  const q = get("q");
  // Cut by characters (not UTF-16 units) so an emoji is never split, then trim again.
  if (q) criteria.q = Array.from(q).slice(0, MAX_Q).join("").trim() || undefined;
  if (!criteria.q) delete criteria.q;

  const city = get("city");
  if (city && markets.some((m) => m.slug === city)) criteria.city = city;

  const [minPrice, maxPrice] = ordered(num(wholeNumber, get("minPrice")), num(wholeNumber, get("maxPrice")));
  const [minSqft, maxSqft] = ordered(num(wholeNumber, get("minSqft")), num(wholeNumber, get("maxSqft")));
  const [minYear, maxYear] = ordered(num(wholeNumber, get("minYear")), num(wholeNumber, get("maxYear")));
  const beds = num(wholeNumber.min(1).max(5), get("beds"));
  const baths = num(wholeNumber.min(1).max(4), get("baths"));

  const assign: Partial<SearchCriteria> = {
    minPrice,
    maxPrice,
    minBeds: beds,
    minBaths: baths,
    propertyTypes: list<PropertyType>(get("types"), PROPERTY_TYPES),
    minSqft,
    maxSqft,
    minLotAcres: num(positiveDecimal, get("minLot")),
    minYearBuilt: minYear,
    maxYearBuilt: maxYear,
    minGarage: num(wholeNumber.min(1).max(3), get("garage")),
    newConstruction: get("newConstruction") === "1" ? true : undefined,
    maxHoa: num(wholeNumber, get("maxHoa")),
    statuses: list<ListingStatus>(get("status"), STATUS_OPTIONS),
    maxDaysOnMarket: num(wholeNumber, get("maxDom")),
  };
  for (const [key, value] of Object.entries(assign)) {
    if (value !== undefined) (criteria as Record<string, unknown>)[key] = value;
  }

  const sort = get("sort");
  criteria.sort = SORT_OPTIONS.includes(sort as SortOption) ? (sort as SortOption) : "newest";
  criteria.page = num(wholeNumber.min(1), get("page")) ?? 1;

  return { criteria, view: get("view") === "map" ? "map" : "list" };
}

/** Query-string encoding used for canonical URLs: spaces as +, commas literal. */
export function encodeParam(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, "+").replace(/%2C/g, ",");
}

/** Canonical query string (fixed param order, defaults omitted). "" when everything is default. */
export function toQueryString(parsed: ParsedSearch): string {
  const c = parsed.criteria;
  const pairs: [string, string | number | undefined][] = [
    ["q", c.q],
    ["city", c.city],
    ["minPrice", c.minPrice],
    ["maxPrice", c.maxPrice],
    ["beds", c.minBeds],
    ["baths", c.minBaths],
    ["types", c.propertyTypes?.join(",")],
    ["minSqft", c.minSqft],
    ["maxSqft", c.maxSqft],
    ["minLot", c.minLotAcres],
    ["minYear", c.minYearBuilt],
    ["maxYear", c.maxYearBuilt],
    ["garage", c.minGarage],
    ["newConstruction", c.newConstruction ? 1 : undefined],
    ["maxHoa", c.maxHoa],
    ["status", c.statuses?.join(",")],
    ["maxDom", c.maxDaysOnMarket],
    ["sort", c.sort && c.sort !== "newest" ? c.sort : undefined],
    ["page", c.page && c.page > 1 ? c.page : undefined],
    ["view", parsed.view === "map" ? "map" : undefined],
  ];
  return pairs
    .filter((p): p is [string, string | number] => p[1] !== undefined && p[1] !== "")
    .map(([k, v]) => `${k}=${encodeParam(String(v))}`)
    .join("&");
}

/** True when any filter (not sort/page/view) is set. */
export function hasActiveFilters(criteria: SearchCriteria): boolean {
  const { sort: _sort, page: _page, pageSize: _pageSize, ...filters } = criteria;
  void _sort;
  void _page;
  void _pageSize;
  return Object.values(filters).some((v) => v !== undefined);
}
