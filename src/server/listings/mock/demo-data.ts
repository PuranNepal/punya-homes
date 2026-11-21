import "server-only";
import { MARKETS } from "@/config/markets";
import type { Listing } from "@/domain/listing";
import { generateDemoListings } from "./generate";

export const DEMO_SEED = 20261121;
export const DEMO_COUNT = 120;
export const DEMO_REFERENCE_DATE = "2026-11-01";

let cached: Listing[] | undefined;

/** The development dataset (Phase 2 persists this same output to Postgres). */
export function getDemoListings(): Listing[] {
  cached ??= generateDemoListings({
    seed: DEMO_SEED,
    count: DEMO_COUNT,
    markets: MARKETS,
    referenceDate: DEMO_REFERENCE_DATE,
  });
  return cached;
}
