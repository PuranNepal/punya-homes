import { afterEach, describe, expect, test, vi } from "vitest";
import { SITE_DEFAULTS, type SiteSettings } from "@/config/site-defaults";
import { parseEnv } from "@/server/config/env";
import { resolveAccess } from "@/server/config/access";
import { createSettingsCache } from "@/server/settings/settings-store";

const custom: SiteSettings = { ...SITE_DEFAULTS, brokeragePhone: "(615) 555-0100" };

afterEach(() => vi.restoreAllMocks());

describe("settings cache", () => {
  test("a failing loader serves the defaults, and the site stays private", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const cache = createSettingsCache(() => Promise.reject(new Error("db down")), { ttlMs: 1000 });
    const result = await cache.get();
    expect(result).toBe(SITE_DEFAULTS);
    const productionEnv = parseEnv({
      NODE_ENV: "production",
      APP_MODE: "production",
      PUBLIC_ACCESS: "public",
      LAUNCH_APPROVED: "true",
      PROPERTY_DATA_PROVIDER: "authorized_idx",
    });
    expect(resolveAccess(productionEnv, result).isPublic).toBe(false);
  });

  test("a failure is logged once per load, without the error text", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const cache = createSettingsCache(() => Promise.reject(new Error("secret-in-message")), { ttlMs: 1000 });
    await cache.get();
    await cache.get();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(spy.mock.calls)).not.toContain("secret-in-message");
  });

  test("serves the cached value until the TTL passes, then reloads; invalidate forces a reload", async () => {
    let t = 0;
    const load = vi.fn(async () => custom);
    const cache = createSettingsCache(load, { ttlMs: 1000, now: () => t });
    await cache.get();
    t = 999;
    await cache.get();
    expect(load).toHaveBeenCalledTimes(1);
    t = 1000;
    await cache.get();
    expect(load).toHaveBeenCalledTimes(2);
    cache.invalidate();
    await cache.get();
    expect(load).toHaveBeenCalledTimes(3);
  });

  test("concurrent gets share one in-flight load", async () => {
    const load = vi.fn(async () => custom);
    const cache = createSettingsCache(load, { ttlMs: 1000 });
    const results = await Promise.all([cache.get(), cache.get(), cache.get()]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r === custom)).toBe(true);
  });
});
