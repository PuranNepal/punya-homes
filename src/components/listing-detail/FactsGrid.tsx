import { formatPrice, formatPropertyType, formatStatus } from "@/domain/format";
import type { Listing } from "@/domain/listing";

export function FactsGrid({ listing }: { listing: Listing }) {
  const baths = (listing.bathsFull ?? 0) + (listing.bathsHalf ?? 0) * 0.5;
  const facts: [string, string][] = [];
  if (listing.price !== null && listing.price > 0) facts.push(["Price", formatPrice(listing.price)]);
  if (listing.beds !== undefined && listing.beds > 0) facts.push(["Bedrooms", String(listing.beds)]);
  if (baths > 0) facts.push(["Bathrooms", String(baths)]);
  if (listing.sqft !== undefined && listing.sqft > 0) facts.push(["Square feet", listing.sqft.toLocaleString("en-US")]);
  if (listing.lotSizeAcres !== undefined && listing.lotSizeAcres > 0) {
    facts.push(["Lot size", `${listing.lotSizeAcres} acres`]);
  }
  if (listing.yearBuilt !== undefined) facts.push(["Year built", String(listing.yearBuilt)]);
  facts.push(["Property type", formatPropertyType(listing.propertyType)]);
  facts.push(["Status", formatStatus(listing.status)]);
  if (listing.daysOnMarket !== undefined) facts.push(["Days on market", String(listing.daysOnMarket)]);

  return (
    <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-border bg-white p-5 sm:grid-cols-3">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-charcoal/70">{label}</dt>
          <dd className="font-semibold text-navy-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
