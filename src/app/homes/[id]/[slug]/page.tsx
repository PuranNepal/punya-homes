import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FormTabs, type FormTab } from "@/components/inquiry/FormTabs";
import { ContactPanel } from "@/components/listing-detail/ContactPanel";
import { DetailSections } from "@/components/listing-detail/DetailSections";
import { FactsGrid } from "@/components/listing-detail/FactsGrid";
import { ListingGallery } from "@/components/listing-detail/ListingGallery";
import { MobileContactBar } from "@/components/listing-detail/MobileContactBar";
import { SimilarHomes } from "@/components/listing-detail/SimilarHomes";
import { Badge } from "@/components/ui/Badge";
import { Container } from "@/components/ui/Container";
import type { Listing } from "@/domain/listing";
import { HeartButton } from "@/components/saved/HeartButton";
import { decodeListingId, formatPrice, formatStatus, listingPath, listingSlug } from "@/domain/format";
import { getEnv } from "@/server/config/env";
import { getListingService } from "@/server/listings/listing-service";
import { getSigningSecret, issueFormToken } from "@/server/security/form-token";
import { getSiteSettings } from "@/server/settings/settings-store";

const TABS: FormTab[] = [
  { id: "showing", label: "Schedule a Showing", kind: "showing" },
  { id: "question", label: "Ask a Question", kind: "question" },
  { id: "message", label: "Send a Message", kind: "property_info" },
];

/** Similar homes are optional: a failure hides the section instead of breaking the page. */
async function similarHomes(listing: Listing): Promise<Listing[]> {
  try {
    return await getListingService().getSimilar(listing);
  } catch (err) {
    console.error("Similar homes failed", err instanceof Error ? err.name : "unknown error");
    return [];
  }
}

export async function generateMetadata({ params }: PageProps<"/homes/[id]/[slug]">): Promise<Metadata> {
  const listing = await getListingService().getById(decodeListingId((await params).id));
  if (!listing) return { title: "Home not found | Punya Homes" };
  const line1 = listing.address.displayAddress ? listing.address.line1 : "Home";
  return { title: `${line1}, ${listing.address.city}, TN | Punya Homes` };
}

export default async function ListingPage({ params, searchParams }: PageProps<"/homes/[id]/[slug]">) {
  const { id, slug } = await params;
  const { inquiry } = await searchParams;
  const listing = await getListingService().getById(decodeListingId(id));
  if (!listing) notFound();
  if (slug !== listingSlug(listing)) redirect(listingPath(listing));

  const { address } = listing;
  const settings = await getSiteSettings();
  const active = TABS.find((t) => t.id === inquiry)?.id ?? "showing";
  const token = issueFormToken(getSigningSecret(getEnv()), new Date());
  const formListing = {
    id: listing.ref.listingId,
    address: address.displayAddress ? `${address.line1}, ${address.city}, ${address.state}` : null,
    mlsId: listing.mlsId,
  };

  return (
    <Container className="py-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <ListingGallery media={listing.media} title={address.displayAddress ? address.line1 : "Home"} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={listing.status === "active" ? "success" : "neutral"}>{formatStatus(listing.status)}</Badge>
              {listing.isDemo && <Badge tone="demo">DEMO</Badge>}
              <HeartButton
                listingRef={listing.ref}
                address={address.displayAddress ? address.line1 : null}
                className="ml-auto border border-border shadow-none"
              />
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
          <section id="contact-punya" aria-labelledby="contact-punya-heading" className="scroll-mt-24">
            <h2 id="contact-punya-heading" className="mb-4 text-2xl font-semibold">
              Contact Punya
            </h2>
            <FormTabs
              tabs={TABS}
              active={active}
              param="inquiry"
              anchor="contact-punya"
              listing={formListing}
              token={token}
              settings={settings}
            />
          </section>
        </div>
        <aside aria-label="Contact" className="lg:sticky lg:top-24 lg:self-start">
          <ContactPanel settings={settings} />
        </aside>
      </div>
      <SimilarHomes listings={await similarHomes(listing)} />
      <MobileContactBar settings={settings} />
    </Container>
  );
}
