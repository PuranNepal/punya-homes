export type RateLimiter = {
  hit(key: string, now: number): { allowed: boolean; retryAfterMs: number };
};

/** In-memory sliding-window limiter. Per-process: a best-effort guard, not a global quota. */
export function createMemoryRateLimiter(opts: { limit: number; windowMs: number }): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    hit(key, now) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < opts.windowMs);
      if (recent.length >= opts.limit) {
        hits.set(key, recent);
        return { allowed: false, retryAfterMs: Math.max(1, recent[0]! + opts.windowMs - now) };
      }
      recent.push(now);
      hits.set(key, recent);
      // Opportunistic cleanup so abandoned keys do not accumulate.
      if (hits.size > 10_000) {
        for (const [k, ts] of hits) {
          if (ts.every((t) => now - t >= opts.windowMs)) hits.delete(k);
        }
      }
      return { allowed: true, retryAfterMs: 0 };
    },
  };
}
