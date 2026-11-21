import { notFound, redirect } from "next/navigation";
import { decodeListingId, listingPath } from "@/domain/format";
import { getListingService } from "@/server/listings/listing-service";

export default async function ListingRedirectPage({ params }: PageProps<"/homes/[id]">) {
  const { id } = await params;
  const listing = await getListingService().getById(decodeListingId(id));
  if (!listing) notFound();
  redirect(listingPath(listing));
}
