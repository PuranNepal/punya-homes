import type { Listing } from "@/domain/listing";

/** Where the mock provider gets its fictional listings. */
export interface DemoListingSource {
  loadAll(): Promise<Listing[]>;
}

/** Demo data could not be loaded (database unreachable, not migrated, or not seeded). */
export class DemoDataUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "DemoDataUnavailableError";
  }
}

/** In-memory source, used by tests. */
export class StaticDemoListingSource implements DemoListingSource {
  constructor(private readonly listings: Listing[]) {}
  async loadAll(): Promise<Listing[]> {
    return this.listings;
  }
}
