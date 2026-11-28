import { describe, expect, test } from "vitest";
import { parseSaved, SAVED_HOMES_MAX, toggleSaved, type SavedRef } from "@/lib/saved-homes-store";

const ref = (n: number): SavedRef => ({ providerKey: "mock", listingId: `demo-${String(n).padStart(4, "0")}` });

describe("parseSaved", () => {
  test("bad JSON gives an empty list", () => {
    expect(parseSaved("not json")).toEqual([]);
    expect(parseSaved(null)).toEqual([]);
  });

  test("wrong shapes are dropped", () => {
    expect(parseSaved(JSON.stringify({ a: 1 }))).toEqual([]);
    expect(parseSaved(JSON.stringify([{ providerKey: 1 }, "x", ref(1)]))).toEqual([ref(1)]);
  });

  test("duplicates are removed", () => {
    expect(parseSaved(JSON.stringify([ref(1), ref(1), ref(2)]))).toEqual([ref(1), ref(2)]);
  });

  test("caps at 100", () => {
    const many = Array.from({ length: 150 }, (_, i) => ref(i));
    expect(parseSaved(JSON.stringify(many))).toHaveLength(SAVED_HOMES_MAX);
  });

  test("overlong ids are dropped", () => {
    expect(parseSaved(JSON.stringify([{ providerKey: "mock", listingId: "x".repeat(101) }]))).toEqual([]);
  });
});

describe("toggleSaved", () => {
  test("adds to the front", () => {
    expect(toggleSaved([ref(1)], ref(2))).toEqual([ref(2), ref(1)]);
  });

  test("removes when present", () => {
    expect(toggleSaved([ref(1), ref(2)], ref(1))).toEqual([ref(2)]);
  });

  test("drops the oldest when over the cap", () => {
    const full = Array.from({ length: SAVED_HOMES_MAX }, (_, i) => ref(i));
    const next = toggleSaved(full, ref(999));
    expect(next).toHaveLength(SAVED_HOMES_MAX);
    expect(next[0]).toEqual(ref(999));
    expect(next).not.toContainEqual(ref(SAVED_HOMES_MAX - 1));
  });
});
