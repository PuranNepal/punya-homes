import { ListingCard } from "@/components/listings/ListingCard";
import type { Listing } from "@/domain/listing";

export function SimilarHomes({ listings }: { listings: Listing[] }) {
  if (listings.length === 0) return null;
  return (
    <section aria-labelledby="similar-homes-heading" className="mt-12">
      <h2 id="similar-homes-heading" className="font-heading text-2xl font-semibold text-navy-900">
        Similar homes
      </h2>
      <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {listings.map((l) => (
          <li key={`${l.ref.providerKey}:${l.ref.listingId}`}>
            <ListingCard listing={l} />
          </li>
        ))}
      </ul>
    </section>
  );
}
