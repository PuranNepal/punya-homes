import { describe, expect, test } from "vitest";
import { MARKETS } from "@/config/markets";
import { StaticDemoListingSource } from "@/server/listings/mock/demo-source";
import { generateDemoListings } from "@/server/listings/mock/generate";
import { MockPropertyProvider } from "@/server/listings/mock/mock-provider";
import { runProviderContract } from "../../../contract/provider-contract";

const listings = generateDemoListings({ seed: 20261121, count: 120, markets: MARKETS, referenceDate: "2026-11-01" });
const source = new StaticDemoListingSource(listings);

runProviderContract("mock", () => new MockPropertyProvider(source));

describe("mock failure and latency injection", () => {
  test("failure rate 1 rejects every call", async () => {
    const provider = new MockPropertyProvider(source, { failureRate: 1, latencyMs: 0 });
    await expect(provider.searchProperties({})).rejects.toThrow("Simulated provider failure");
    await expect(provider.getPropertyById("demo-0001")).rejects.toThrow("Simulated provider failure");
  });

  test("failure rate 0 never rejects", async () => {
    const provider = new MockPropertyProvider(source, { failureRate: 0, latencyMs: 0 });
    await expect(provider.searchProperties({})).resolves.toBeDefined();
  });

  test("search total counts every match, not just the page", async () => {
    const result = await new MockPropertyProvider(source).searchProperties({ pageSize: 5 });
    expect(result.listings).toHaveLength(5);
    expect(result.total).toBe(listings.filter((l) => l.status === "active").length);
  });
});

describe("simulationFor", () => {
  test("development uses the configured values", async () => {
    const { simulationFor } = await import("@/server/listings/mock/mock-provider");
    const { parseEnv } = await import("@/server/config/env");
    expect(simulationFor(parseEnv({ MOCK_LATENCY_MS: "100", MOCK_FAILURE_RATE: "0.2" }))).toEqual({
      latencyMs: 100,
      failureRate: 0.2,
    });
  });

  test("production never simulates", async () => {
    const { simulationFor } = await import("@/server/listings/mock/mock-provider");
    const { parseEnv } = await import("@/server/config/env");
    expect(
      simulationFor(parseEnv({ APP_MODE: "production", MOCK_LATENCY_MS: "100", MOCK_FAILURE_RATE: "1" })),
    ).toEqual({ latencyMs: 0, failureRate: 0 });
  });
});
