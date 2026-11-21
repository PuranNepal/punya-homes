import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DetailSections } from "@/components/listing-detail/DetailSections";
import { FactsGrid } from "@/components/listing-detail/FactsGrid";
import { ListingImage } from "@/components/listings/ListingImage";
import { Badge } from "@/components/ui/Badge";
import { Container } from "@/components/ui/Container";
import { decodeListingId, formatPrice, formatStatus, listingPath, listingSlug } from "@/domain/format";
import { getListingService } from "@/server/listings/listing-service";

export async function generateMetadata({ params }: PageProps<"/homes/[id]/[slug]">): Promise<Metadata> {
  const listing = await getListingService().getById(decodeListingId((await params).id));
  if (!listing) return { title: "Home not found | Punya Homes" };
  const line1 = listing.address.displayAddress ? listing.address.line1 : "Home";
  return { title: `${line1}, ${listing.address.city}, TN | Punya Homes` };
}

export default async function ListingPage({ params }: PageProps<"/homes/[id]/[slug]">) {
  const { id, slug } = await params;
  const listing = await getListingService().getById(decodeListingId(id));
  if (!listing) notFound();
  if (slug !== listingSlug(listing)) redirect(listingPath(listing));

  const { address } = listing;

  return (
    <Container className="py-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          {/* Gallery slot (Task 2 replaces this with the photo gallery). */}
          <div className="overflow-hidden rounded-2xl">
            <ListingImage media={listing.media[0]} priority />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={listing.status === "active" ? "success" : "neutral"}>{formatStatus(listing.status)}</Badge>
              {listing.isDemo && <Badge tone="demo">DEMO</Badge>}
            </div>
            <p className="mt-3 font-heading text-3xl font-semibold text-navy-900">{formatPrice(listing.price)}</p>
            {address.displayAddress ? (
              <h1 className="mt-1 text-2xl font-semibold">{address.line1}</h1>
            ) : (
              <h1 className="mt-1 text-2xl font-semibold italic">Address withheld</h1>
            )}
            <p className="text-charcoal/80">
              {address.city}, {address.state} {address.postalCode}
            </p>
          </div>
          <FactsGrid listing={listing} />
          <DetailSections listing={listing} />
        </div>
        <aside aria-label="Contact" className="lg:sticky lg:top-24 lg:self-start">
          {/* Contact panel slot (Task 9 fills this). */}
        </aside>
      </div>
    </Container>
  );
}
