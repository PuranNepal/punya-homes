import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { punyaDb?: PrismaClient };

/** Shared Prisma client, reused across dev hot reloads. Server only. */
export function getDb(): PrismaClient {
  if (!globalForDb.punyaDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set. See docs/SETUP.md.");
    globalForDb.punyaDb = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  }
  return globalForDb.punyaDb;
}
