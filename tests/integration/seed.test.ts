import { afterAll, describe, expect, test } from "vitest";
import { seedDemoListings } from "../../prisma/seed";
import { getDb } from "@/server/db/client";

const db = getDb();

afterAll(async () => {
  await db.$disconnect();
});

describe("demo listing seed", () => {
  test("seeds 120 listings", async () => {
    expect(await seedDemoListings(db)).toBe(120);
    expect(await db.demoListing.count()).toBe(120);
  });

  test("seeding twice does not duplicate", async () => {
    await seedDemoListings(db);
    expect(await db.demoListing.count()).toBe(120);
  });

  test("rows are keyed by listing id", async () => {
    const row = await db.demoListing.findUnique({ where: { id: "demo-0001" } });
    expect(row?.mlsId).toBe("DEMO-0001");
  });
});
