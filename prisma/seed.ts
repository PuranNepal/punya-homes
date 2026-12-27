import { config } from "dotenv";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { pgAdapterConfig } from "../src/server/db/pool-config";
import { seedDemoListings } from "../src/server/listings/mock/seed-demo";

export { seedDemoListings };

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  config({ path: ".env.local" });
  config();
  const db = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  seedDemoListings(db)
    .then((n) => console.log(`Seeded ${n} demo listings.`))
    .finally(() => db.$disconnect());
}
