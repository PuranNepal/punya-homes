import type { Listing, ListingStatus, PropertyType } from "./listing";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-US");

export function formatPrice(price: number | null): string {
  return price === null ? "Price not available" : usd.format(price);
}

/** (2, 1) → "2.5 ba". Returns null when there is no bath data. */
export function formatBaths(full?: number, half?: number): string | null {
  if (full === undefined && half === undefined) return null;
  const total = (full ?? 0) + (half ?? 0) * 0.5;
  return `${total} ba`;
}

export function formatBeds(beds?: number): string | null {
  return beds === undefined ? null : `${beds} bd`;
}

export function formatSqft(sqft?: number): string | null {
  return sqft === undefined ? null : `${int.format(sqft)} sq ft`;
}

const TYPE_LABELS: Record<PropertyType, string> = {
  single_family: "Single-family",
  townhome: "Townhome",
  condo: "Condominium",
  multi_family: "Multifamily",
  land: "Land",
};

export function formatPropertyType(type: PropertyType): string {
  return TYPE_LABELS[type];
}

const STATUS_LABELS: Record<ListingStatus, string> = {
  active: "Active",
  pending: "Pending",
  under_contract: "Under Contract",
  closed: "Closed",
  withdrawn: "Withdrawn",
  unknown: "Status unavailable",
};

export function formatStatus(status: ListingStatus): string {
  return STATUS_LABELS[status];
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Clean, shareable URL. The listing id is always the last segment. */
export function listingPath(listing: Listing): string {
  const parts = [
    listing.address.displayAddress ? listing.address.line1 : null,
    listing.address.city,
    listing.ref.listingId,
  ].filter((p): p is string => Boolean(p));
  return `/homes/${slugify(parts.join(" "))}`;
}
