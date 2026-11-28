// Adds one new fictional demo listing so a saved search sees a new match:
//   pnpm demo:add-listing [--city franklin]
// Development only. Imports only pure modules (tsx cannot load `server-only`).
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { MARKETS } from "../src/config/markets";
import { PrismaClient } from "../src/generated/prisma/client";
import { parseEnv } from "../src/server/config/env";
import { pgAdapterConfig } from "../src/server/db/pool-config";
import { generateAddedDemoListing } from "../src/server/listings/mock/generate";

config({ path: ".env.local" });
config();

function cityArg(argv: string[]): string {
  const i = argv.indexOf("--city");
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : "franklin";
}

async function main() {
  const env = parseEnv({ ...process.env, NODE_ENV: process.env.NODE_ENV ?? "development" });
  if (env.APP_MODE !== "development") throw new Error("demo:add-listing only runs with APP_MODE=development.");
  const slug = cityArg(process.argv.slice(2));
  const market = MARKETS.find((m) => m.slug === slug);
  if (!market) throw new Error(`Unknown city "${slug}". Use one of: ${MARKETS.map((m) => m.slug).join(", ")}`);

  const db = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  try {
    const rows = await db.demoListing.findMany({ select: { mlsId: true } });
    const numbers = rows.map((r) => Number(/^DEMO-(\d{4})$/.exec(r.mlsId)?.[1] ?? 0));
    const next = Math.max(0, ...numbers) + 1;
    if (next > 9999) throw new Error("No free DEMO-#### numbers left.");
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
    const listing = generateAddedDemoListing({ number: next, market, today });
    await db.demoListing.create({ data: { id: listing.ref.listingId, mlsId: listing.mlsId!, data: listing } });
    console.log(`Added ${listing.mlsId} in ${market.name}. The site picks it up within 30 seconds.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "add listing failed");
  process.exitCode = 1;
});
