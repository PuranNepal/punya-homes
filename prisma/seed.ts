import { config } from "dotenv";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { MARKETS } from "../src/config/markets";
import { PrismaClient } from "../src/generated/prisma/client";
import { generateDemoListings } from "../src/server/listings/mock/generate";

export const DEMO_SEED = 20261121;
export const DEMO_COUNT = 120;
export const DEMO_REFERENCE_DATE = "2026-11-01";

/** Upserts the fictional demo listings. Safe to run repeatedly. Returns the number written. */
export async function seedDemoListings(db: PrismaClient): Promise<number> {
  const listings = generateDemoListings({
    seed: DEMO_SEED,
    count: DEMO_COUNT,
    markets: MARKETS,
    referenceDate: DEMO_REFERENCE_DATE,
  });
  await db.$transaction(
    listings.map((l) =>
      db.demoListing.upsert({
        where: { id: l.ref.listingId },
        create: { id: l.ref.listingId, mlsId: l.mlsId!, data: l },
        update: { mlsId: l.mlsId!, data: l },
      }),
    ),
  );
  return listings.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  config({ path: ".env.local" });
  config();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  seedDemoListings(db)
    .then((n) => console.log(`Seeded ${n} demo listings.`))
    .finally(() => db.$disconnect());
}
