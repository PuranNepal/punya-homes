import { featuredMarkets, MARKETS } from "@/config/markets";
import type { Listing, ListingMedia, ListingStatus } from "@/domain/listing";
import type { FilterOptions, SearchCriteria, SearchResult } from "@/domain/search";
import { PAGE_SIZE } from "@/domain/search-params";
import type { AppEnv } from "@/server/config/env";
import type { PropertyDataProvider, ProviderCapabilities } from "../provider";
import type { DemoListingSource } from "./demo-source";
import { buildFilterOptions, matchesCriteria, paginate, sortListings } from "./search";

/** Development-only simulation of a slow or failing IDX connection. */
export type MockSimulation = { latencyMs?: number; failureRate?: number };

/** Simulation settings for the current mode. Production never simulates. */
export function simulationFor(env: AppEnv): MockSimulation {
  return env.APP_MODE === "production"
    ? { latencyMs: 0, failureRate: 0 }
    : { latencyMs: env.MOCK_LATENCY_MS, failureRate: env.MOCK_FAILURE_RATE };
}

/** Development provider over fictional demo listings (stored in Postgres, or in memory for tests). */
export class MockPropertyProvider implements PropertyDataProvider {
  readonly key = "mock";
  readonly capabilities: ProviderCapabilities = {
    kind: "api",
    supportsMapSearch: true,
    supportsFeatured: true,
    supportsStatusLookup: true,
    supportsSavedSearchSync: false,
  };

  constructor(
    private readonly source: DemoListingSource,
    private readonly simulation: MockSimulation = {},
  ) {}

  /** Loads listings after applying simulated latency/failure. */
  private async load(): Promise<Listing[]> {
    const { latencyMs = 0, failureRate = 0 } = this.simulation;
    if (latencyMs > 0) await new Promise((r) => setTimeout(r, latencyMs));
    if (failureRate > 0 && Math.random() < failureRate) throw new Error("Simulated provider failure");
    return this.source.loadAll();
  }

  private async findById(id: string): Promise<Listing | undefined> {
    return (await this.load()).find((l) => l.ref.listingId === id);
  }

  async searchProperties(criteria: SearchCriteria): Promise<SearchResult> {
    const matches = (await this.load()).filter((l) => matchesCriteria(l, criteria, MARKETS));
    const pageSize = criteria.pageSize ?? PAGE_SIZE;
    const sorted = sortListings(matches, criteria.sort ?? "newest");
    const { items, page } = paginate(sorted, criteria.page ?? 1, pageSize);
    return { listings: items, total: matches.length, page, pageSize };
  }

  async getPropertyById(id: string): Promise<Listing | null> {
    return (await this.findById(id)) ?? null;
  }

  async getFeaturedProperties(opts?: { limit?: number }): Promise<Listing[]> {
    const listings = await this.load();
    const limit = opts?.limit ?? 6;
    const out: Listing[] = [];
    for (const market of featuredMarkets()) {
      const first = listings.find((l) => l.address.city === market.name && l.status === "active");
      if (first) out.push(first);
      if (out.length >= limit) break;
    }
    return out;
  }

  async getPropertyImages(id: string): Promise<ListingMedia[]> {
    return (await this.findById(id))?.media ?? [];
  }

  async getListingStatus(id: string): Promise<ListingStatus> {
    return (await this.findById(id))?.status ?? "unknown";
  }

  async getAvailableFilters(): Promise<FilterOptions> {
    await this.load();
    return buildFilterOptions(MARKETS);
  }
}
