import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import {
  formatBaths,
  formatBeds,
  formatPrice,
  formatPropertyType,
  formatSqft,
  formatStatus,
  listingPath,
} from "@/domain/format";
import type { Listing, ListingStatus } from "@/domain/listing";
import { HeartButton } from "@/components/saved/HeartButton";
import { ListingImage } from "./ListingImage";

const STATUS_TONE: Record<ListingStatus, "success" | "warning" | "neutral"> = {
  active: "success",
  pending: "warning",
  under_contract: "warning",
  closed: "neutral",
  withdrawn: "neutral",
  unknown: "neutral",
};

export function ListingCard({ listing, priority }: { listing: Listing; priority?: boolean }) {
  const facts = [
    formatBeds(listing.beds),
    formatBaths(listing.bathsFull, listing.bathsHalf),
    formatSqft(listing.sqft),
  ].filter((f): f is string => f !== null);
  const { address } = listing;
  const href = listingPath(listing);

  return (
    <Card className="flex h-full flex-col">
      <div className="relative">
        <ListingImage media={listing.media[0]} priority={priority} />
        <HeartButton
          listingRef={listing.ref}
          address={address.displayAddress ? address.line1 : null}
          className="absolute right-3 top-3"
        />
        <div className="absolute left-3 top-3 flex gap-2">
          <Badge tone={STATUS_TONE[listing.status]}>{formatStatus(listing.status)}</Badge>
          {listing.isDemo && <Badge tone="demo">DEMO</Badge>}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <p className="font-heading text-2xl font-semibold text-navy-900">{formatPrice(listing.price)}</p>
        <div className="text-sm">
          {address.displayAddress ? (
            <p className="font-medium">{address.line1}</p>
          ) : (
            <p className="font-medium italic">Address withheld</p>
          )}
          <p className="text-charcoal/80">
            {address.city}, {address.state} {address.postalCode}
          </p>
        </div>
        {facts.length > 0 && (
          <p className="text-sm font-medium">
            {facts.map((f, i) => (
              <span key={f}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                {f}
              </span>
            ))}
          </p>
        )}
        <p className="text-sm text-charcoal/80">{formatPropertyType(listing.propertyType)}</p>
        <div className="mt-auto pt-3">
          <Link
            href={href}
            className="inline-flex min-h-11 items-center rounded-full border border-navy-900 px-5 text-sm font-semibold text-navy-900 hover:bg-surface-muted"
          >
            View Details
            <span className="sr-only">
              {" "}
              for {address.displayAddress ? address.line1 : "this home"}, {address.city}
            </span>
          </Link>
        </div>
      </div>
    </Card>
  );
}
