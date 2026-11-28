import { config } from "dotenv";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { MARKETS } from "../src/config/markets";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgAdapterConfig } from "../src/server/db/pool-config";
import { DEMO_COUNT, DEMO_REFERENCE_DATE, DEMO_SEED } from "../src/server/listings/mock/demo-constants";
import { generateDemoListings } from "../src/server/listings/mock/generate";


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

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  config({ path: ".env.local" });
  config();
  const db = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  seedDemoListings(db)
    .then((n) => console.log(`Seeded ${n} demo listings.`))
    .finally(() => db.$disconnect());
}
