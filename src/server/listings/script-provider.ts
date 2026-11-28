// Pure module (no `server-only`): the listing search used by command-line jobs (scripts/run-alerts.ts).
// Mirrors factory.ts and the listing service's cross-provider rule, without the server-only imports.
import type { SearchCriteria, SearchResult } from "@/domain/search";
import type { PrismaClient } from "@/generated/prisma/client";
import type { AppEnv } from "@/server/config/env";
import { MockPropertyProvider } from "./mock/mock-provider";
import { PrismaDemoListingSource } from "./mock/prisma-demo-source";
import { NotImplementedError } from "./provider";

export function getScriptListingSearch(env: AppEnv, db: PrismaClient): (criteria: SearchCriteria) => Promise<SearchResult> {
  switch (env.PROPERTY_DATA_PROVIDER) {
    case "mock": {
      // No simulated latency or failures in a job.
      const provider = new MockPropertyProvider(new PrismaDemoListingSource(db));
      return async (criteria) => {
        const result = await provider.searchProperties(criteria);
        // Same rule as the listing service: demo listings never leave in production.
        if (env.APP_MODE !== "production") return result;
        const listings = result.listings.filter((l) => !l.isDemo);
        return { ...result, listings, total: listings.length };
      };
    }
    case "authorized_idx":
      throw new NotImplementedError(
        "Authorized IDX provider is not implemented. It stays disabled until approvals — see IDX_INTEGRATION.md.",
      );
  }
}
