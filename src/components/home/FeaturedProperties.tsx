import { ListingCard } from "@/components/listings/ListingCard";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { Listing } from "@/domain/listing";

export function FeaturedProperties({ listings }: { listings: Listing[] }) {
  return (
    <section aria-labelledby="featured-properties" className="bg-surface-muted py-16">
      <Container>
        <div id="featured-properties" className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading eyebrow="For sale" title="Featured properties" />
          <Button href="/search" variant="secondary">
            See all homes
          </Button>
        </div>
        {listings.length === 0 ? (
          <p className="mt-8 text-lg">Featured homes will appear here.</p>
        ) : (
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="featured-grid">
            {listings.map((l, i) => (
              <li key={l.ref.listingId}>
                <ListingCard listing={l} priority={i < 3} />
              </li>
            ))}
          </ul>
        )}
      </Container>
    </section>
  );
}
