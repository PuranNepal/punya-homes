import { describe, expect, test } from "vitest";
import { parseEnv } from "@/server/config/env";
import { getSigningSecret } from "@/server/security/form-token";

describe("getSigningSecret", () => {
  test("returns the env secret", () => {
    const s = "z".repeat(40);
    expect(getSigningSecret(parseEnv({ TOKEN_SIGNING_SECRET: s }))).toBe(s);
    expect(getSigningSecret(parseEnv({ TOKEN_SIGNING_SECRET: s, NODE_ENV: "production" }))).toBe(s);
  });
  test("falls back to a 32+ char dev constant on the dev server in development", () => {
    expect(getSigningSecret(parseEnv({ NODE_ENV: "development" })).length).toBeGreaterThanOrEqual(32);
  });
  test("throws in production without a secret", () => {
    expect(() => getSigningSecret(parseEnv({ APP_MODE: "production", NODE_ENV: "development" }))).toThrow();
  });
  test("throws on a production server (the hosted demo) without a secret, even with APP_MODE=development", () => {
    expect(() => getSigningSecret(parseEnv({ APP_MODE: "development", NODE_ENV: "production" }))).toThrow(
      /TOKEN_SIGNING_SECRET/,
    );
    expect(() => getSigningSecret(parseEnv({}))).toThrow(/TOKEN_SIGNING_SECRET/);
  });
});
