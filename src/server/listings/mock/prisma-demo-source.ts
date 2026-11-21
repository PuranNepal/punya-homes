import type { Listing } from "@/domain/listing";
import { listingSchema } from "@/domain/listing-schema";
import type { PrismaClient } from "@/generated/prisma/client";
import { DemoDataUnavailableError, type DemoListingSource } from "./demo-source";

/** Reads demo listings from Postgres, validating each row. Cached briefly so admin edits show up quickly. */
export class PrismaDemoListingSource implements DemoListingSource {
  private cache: { at: number; listings: Listing[] } | undefined;
  private readonly ttlMs: number;

  private readonly getDb: () => PrismaClient;

  /** Accepts a client, or a factory so a missing DATABASE_URL surfaces as "unavailable" on first use. */
  constructor(db: PrismaClient | (() => PrismaClient), opts?: { ttlMs?: number }) {
    this.getDb = typeof db === "function" ? db : () => db;
    this.ttlMs = opts?.ttlMs ?? 30_000;
  }

  async loadAll(): Promise<Listing[]> {
    if (this.cache && Date.now() - this.cache.at < this.ttlMs) return this.cache.listings;

    let rows: { id: string; data: unknown }[];
    try {
      rows = await this.getDb().demoListing.findMany({ select: { id: true, data: true }, orderBy: { mlsId: "asc" } });
    } catch (cause) {
      throw new DemoDataUnavailableError("Demo listings database is unreachable. See docs/SETUP.md.", { cause });
    }

    const listings: Listing[] = [];
    for (const row of rows) {
      const parsed = listingSchema.safeParse(row.data);
      if (parsed.success) listings.push(parsed.data);
      else console.warn(`[demo-listings] skipping invalid row ${row.id}`);
    }
    if (listings.length === 0) {
      throw new DemoDataUnavailableError("No demo listings found. Run: pnpm db:seed");
    }
    this.cache = { at: Date.now(), listings };
    return listings;
  }
}
