import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { seedDemoListings } from "../../prisma/seed";
import { PrismaClient } from "@/generated/prisma/client";
import { getDb } from "@/server/db/client";
import { pgAdapterConfig } from "@/server/db/pool-config";
import { DemoDataUnavailableError } from "@/server/listings/mock/demo-source";
import { PrismaDemoListingSource } from "@/server/listings/mock/prisma-demo-source";

const db = getDb();

afterEach(async () => {
  vi.restoreAllMocks();
  await seedDemoListings(db);
});

afterAll(async () => {
  await db.$disconnect();
});

describe("PrismaDemoListingSource", () => {
  test("loads all 120 seeded listings", async () => {
    await seedDemoListings(db);
    expect(await new PrismaDemoListingSource(db).loadAll()).toHaveLength(120);
  });

  test("caches within the TTL", async () => {
    const source = new PrismaDemoListingSource(db, { ttlMs: 60_000 });
    const spy = vi.spyOn(db.demoListing, "findMany");
    await source.loadAll();
    await source.loadAll();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  test("skips a corrupted row and keeps the rest", async () => {
    await db.demoListing.update({ where: { id: "demo-0001" }, data: { data: {} } });
    const loaded = await new PrismaDemoListingSource(db).loadAll();
    expect(loaded).toHaveLength(119);
    expect(loaded.some((l) => l.ref.listingId === "demo-0001")).toBe(false);
  });

  test("empty table is reported as unavailable", async () => {
    await db.demoListing.deleteMany();
    await expect(new PrismaDemoListingSource(db).loadAll()).rejects.toBeInstanceOf(DemoDataUnavailableError);
  });

  test("unreachable database is reported as unavailable", async () => {
    const bad = new PrismaClient({
      adapter: new PrismaPg(
        pgAdapterConfig({ ...process.env, DATABASE_URL: "postgres://postgres:postgres@localhost:1/none?connect_timeout=2" }),
      ),
    });
    await expect(new PrismaDemoListingSource(bad).loadAll()).rejects.toBeInstanceOf(DemoDataUnavailableError);
    await bad.$disconnect();
  });
});
