import "server-only";
import type { AppEnv } from "@/server/config/env";
import { getDemoListings } from "./mock/demo-data";
import { MockPropertyProvider } from "./mock/mock-provider";
import { NotImplementedError, type PropertyDataProvider } from "./provider";

/** Picks the listing data source from configuration. UI code never calls this directly. */
export function getPropertyDataProvider(env: AppEnv): PropertyDataProvider {
  switch (env.PROPERTY_DATA_PROVIDER) {
    case "mock":
      return new MockPropertyProvider(getDemoListings());
    case "authorized_idx":
      throw new NotImplementedError(
        "Authorized IDX provider is not implemented. It stays disabled until approvals — see IDX_INTEGRATION.md.",
      );
  }
}
