import { describe, expect, test } from "vitest";
import { createMemoryRateLimiter } from "@/server/security/rate-limit";

const opts = { limit: 5, windowMs: 10 * 60_000 };

describe("memory rate limiter", () => {
  test("the 6th hit is blocked with retryAfterMs", () => {
    const l = createMemoryRateLimiter(opts);
    for (let i = 0; i < 5; i++) expect(l.hit("k", 1000 + i).allowed).toBe(true);
    const r = l.hit("k", 1005);
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBeGreaterThan(0);
  });

  test("allowed again after the window", () => {
    const l = createMemoryRateLimiter(opts);
    for (let i = 0; i < 6; i++) l.hit("k", 1000);
    expect(l.hit("k", 1000 + opts.windowMs + 1).allowed).toBe(true);
  });

  test("keys are independent", () => {
    const l = createMemoryRateLimiter(opts);
    for (let i = 0; i < 6; i++) l.hit("a", 1000);
    expect(l.hit("b", 1000).allowed).toBe(true);
  });
});
