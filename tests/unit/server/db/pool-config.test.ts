import { describe, expect, test } from "vitest";
import { pgAdapterConfig } from "@/server/db/pool-config";

const URL = "postgres://u:p@localhost:5432/db";

describe("pgAdapterConfig", () => {
  test("development caps the pool at one connection by default", () => {
    expect(pgAdapterConfig({ DATABASE_URL: URL })).toEqual({ connectionString: URL, max: 1 });
  });

  test("production leaves the pool size to the driver unless set", () => {
    expect(pgAdapterConfig({ DATABASE_URL: URL, APP_MODE: "production" })).toEqual({ connectionString: URL });
    expect(pgAdapterConfig({ DATABASE_URL: URL, APP_MODE: "production", DATABASE_POOL_MAX: "8" })).toEqual({
      connectionString: URL,
      max: 8,
    });
  });

  test("a missing DATABASE_URL is a clear error", () => {
    expect(() => pgAdapterConfig({})).toThrow(/DATABASE_URL is not set/);
  });
});
