"use server";

import { z } from "zod";
import type { Listing } from "@/domain/listing";
import { getListingService } from "@/server/listings/listing-service";

export type SavedLookup = { ref: { providerKey: string; listingId: string }; listing: Listing | null };

const refsSchema = z
  .array(
    z.object({
      providerKey: z.string().min(1).max(100),
      listingId: z.string().min(1).max(100),
    }),
  )
  .max(100);

/**
 * Current data for homes saved on the visitor's device. Unknown, filtered (production demo),
 * or failing lookups come back as `listing: null` ("no longer available"). Never throws.
 */
export async function getSavedListings(refs: unknown): Promise<SavedLookup[]> {
  const parsed = refsSchema.safeParse(refs);
  if (!parsed.success) return [];
  const service = getListingService();
  return Promise.all(
    parsed.data.map(async (ref) => {
      try {
        return { ref, listing: await service.getById(ref.listingId) };
      } catch (error) {
        console.error("Saved home lookup failed", error instanceof Error ? error.name : "Error");
        return { ref, listing: null };
      }
    }),
  );
}
