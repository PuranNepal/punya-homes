import type { Listing, ListingStatus, PropertyType } from "./listing";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const int = new Intl.NumberFormat("en-US");

/** IDX feeds often send 0 to mean "unknown", so 0 is shown as unavailable. */
export function formatPrice(price: number | null): string {
  return price === null || price <= 0 ? "Price not available" : usd.format(price);
}

/** (2, 1) → "2.5 ba". Returns null when there is no bath data. */
export function formatBaths(full?: number, half?: number): string | null {
  if (full === undefined && half === undefined) return null;
  const total = (full ?? 0) + (half ?? 0) * 0.5;
  if (total <= 0) return null;
  return `${total} ba`;
}

export function formatBeds(beds?: number): string | null {
  if (beds === undefined) return null;
  return beds === 0 ? "Studio" : `${beds} bd`;
}

export function formatSqft(sqft?: number): string | null {
  return sqft === undefined || sqft <= 0 ? null : `${int.format(sqft)} sq ft`;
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

/** Readable URL slug: street (unless withheld) and city. */
export function listingSlug(listing: Listing): string {
  const parts = [listing.address.displayAddress ? listing.address.line1 : null, listing.address.city].filter(
    (p): p is string => Boolean(p),
  );
  return slugify(parts.join(" "));
}

/** Canonical URL: the id is the lookup key, the slug is decoration and may be corrected by a redirect. */
export function listingPath(listing: Listing): string {
  return `/homes/${encodeURIComponent(listing.ref.listingId)}/${listingSlug(listing)}`;
}

/** Route params may arrive percent-encoded; a malformed escape is used as-is. */
export function decodeListingId(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}
