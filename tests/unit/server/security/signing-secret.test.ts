import { describe, expect, test } from "vitest";
import { parseEnv } from "@/server/config/env";
import { getSigningSecret } from "@/server/security/form-token";

describe("getSigningSecret", () => {
  test("returns the env secret", () => {
    const s = "z".repeat(40);
    expect(getSigningSecret(parseEnv({ TOKEN_SIGNING_SECRET: s }))).toBe(s);
  });
  test("falls back to a 32+ char dev constant in development", () => {
    expect(getSigningSecret(parseEnv({})).length).toBeGreaterThanOrEqual(32);
  });
  test("throws in production without a secret", () => {
    expect(() => getSigningSecret(parseEnv({ APP_MODE: "production" }))).toThrow();
  });
});
