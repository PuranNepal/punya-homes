import { ListingCard } from "@/components/listings/ListingCard";
import type { Listing } from "@/domain/listing";

export function SearchResults({ listings }: { listings: Listing[] }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="search-results">
      {listings.map((l, i) => (
        <li key={l.ref.listingId}>
          <ListingCard listing={l} priority={i < 3} />
        </li>
      ))}
    </ul>
  );
}
