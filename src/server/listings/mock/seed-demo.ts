// Pure module (no `server-only`): shared by prisma/seed.ts and the admin dev tools.
import { MARKETS } from "@/config/markets";
import type { PrismaClient } from "@/generated/prisma/client";
import { DEMO_COUNT, DEMO_REFERENCE_DATE, DEMO_SEED } from "./demo-constants";
import { generateDemoListings } from "./generate";

/** Upserts the fictional demo listings. Safe to run repeatedly. Returns the number written. */
export async function seedDemoListings(db: PrismaClient): Promise<number> {
  const listings = generateDemoListings({
    seed: DEMO_SEED,
    count: DEMO_COUNT,
    markets: MARKETS,
    referenceDate: DEMO_REFERENCE_DATE,
  });
  await db.$transaction([
    // Listings added later with `pnpm demo:add-listing` are removed, so the demo data is the same every time.
    db.demoListing.deleteMany({ where: { id: { notIn: listings.map((l) => l.ref.listingId) } } }),
    ...listings.map((l) =>
      db.demoListing.upsert({
        where: { id: l.ref.listingId },
        create: { id: l.ref.listingId, mlsId: l.mlsId!, data: l },
        update: { mlsId: l.mlsId!, data: l },
      }),
    ),
  ]);
  return listings.length;
}
