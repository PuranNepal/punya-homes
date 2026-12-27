// Pure module (no `server-only`): the Prisma singleton, importable by the proxy, scripts and tests.
// `client.ts` re-exports it for server code.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { pgAdapterConfig } from "./pool-config";

const globalForDb = globalThis as unknown as { punyaDb?: PrismaClient };

/** Shared Prisma client, reused across dev hot reloads. */
export function getDb(): PrismaClient {
  if (!globalForDb.punyaDb) {
    globalForDb.punyaDb = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  }
  return globalForDb.punyaDb;
}
