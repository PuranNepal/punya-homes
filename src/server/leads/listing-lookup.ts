import "server-only";
import { getListingService } from "@/server/listings/listing-service";
import type { ListingSnapshot } from "./record-inquiry";

export type ListingLookup = { providerKey: string; found: boolean | null; snapshot: ListingSnapshot | null };

/**
 * Looks a listing up on the server for an inquiry. Client-supplied prices or addresses are never used.
 * A lookup failure must not lose the lead: it comes back as found: null (unknown) with no snapshot.
 */
export async function lookupListing(listingId: string): Promise<ListingLookup> {
  try {
    const found = await getListingService().getById(listingId);
    if (!found) return { providerKey: "unknown", found: false, snapshot: null };
    return {
      providerKey: found.ref.providerKey,
      found: true,
      snapshot: {
        mlsId: found.mlsId,
        line1: found.address.displayAddress ? found.address.line1 : null,
        city: found.address.city,
        postalCode: found.address.postalCode,
        price: found.price,
      },
    };
  } catch (err) {
    console.error("Listing lookup for inquiry failed", err instanceof Error ? err.name : "unknown error");
    return { providerKey: "unknown", found: null, snapshot: null };
  }
}
