import { afterEach, describe, expect, test, vi } from "vitest";
import robots from "@/app/robots";
import { __resetEnvCacheForTests } from "@/server/config/env";

afterEach(() => {
  vi.unstubAllEnvs();
  __resetEnvCacheForTests();
});

describe("robots.txt", () => {
  test("private site disallows everything", () => {
    __resetEnvCacheForTests();
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  test("public request that is not approved stays disallowed", () => {
    vi.stubEnv("PUBLIC_ACCESS", "public");
    __resetEnvCacheForTests();
    expect(robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });
});
