import "server-only";
import type { AppEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { MockPropertyProvider, simulationFor } from "./mock/mock-provider";
import { PrismaDemoListingSource } from "./mock/prisma-demo-source";
import { NotImplementedError, type PropertyDataProvider } from "./provider";

/** Picks the listing data source from configuration. UI code never calls this directly. */
export function getPropertyDataProvider(env: AppEnv): PropertyDataProvider {
  switch (env.PROPERTY_DATA_PROVIDER) {
    case "mock":
      return new MockPropertyProvider(new PrismaDemoListingSource(getDb), simulationFor(env));
    case "authorized_idx":
      throw new NotImplementedError(
        "Authorized IDX provider is not implemented. It stays disabled until approvals — see IDX_INTEGRATION.md.",
      );
  }
}
