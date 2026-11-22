// Pure module (no `server-only`): used by getDb, scripts/process-outbox.ts, prisma/seed.ts and tests.
import type { PoolConfig } from "pg";
import { parseEnv } from "@/server/config/env";

/**
 * Options for `new PrismaPg(...)` from an environment: the connection string plus the pool cap
 * (DATABASE_POOL_MAX; 1 in development, the driver default otherwise).
 */
export function pgAdapterConfig(raw: Record<string, string | undefined>): PoolConfig {
  const connectionString = raw.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. See docs/SETUP.md.");
  const max = parseEnv(raw).DATABASE_POOL_MAX;
  return max === undefined ? { connectionString } : { connectionString, max };
}
