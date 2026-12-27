import { describe, expect, test } from "vitest";
import { EnvError, parseEnv } from "@/server/config/env";

function issuesOf(raw: Record<string, string | undefined>): string[] {
  try {
    parseEnv(raw);
  } catch (e) {
    if (e instanceof EnvError) return e.issues;
    throw e;
  }
  throw new Error("expected parseEnv to throw");
}

describe("parseEnv", () => {
  test("empty env yields safe defaults", () => {
    expect(parseEnv({})).toEqual({
      ADMIN_EMAILS: [],
      APP_MODE: "development",
      PROPERTY_DATA_PROVIDER: "mock",
      IDX_INTEGRATION_KIND: undefined,
      MOCK_WIDGET_MODE: false,
      IDX_AUTHORIZATION_CONFIRMED: false,
      PUBLIC_ACCESS: "private",
      SITE_ACCESS_PASSWORD: undefined,
      LAUNCH_APPROVED: false,
      MOCK_LATENCY_MS: 0,
      MOCK_FAILURE_RATE: 0,
      MAP_TILE_URL: undefined,
      MAP_TILE_ATTRIBUTION: undefined,
      TOKEN_SIGNING_SECRET: undefined,
      EMAIL_PROVIDER: "none",
      EMAIL_FROM: "Punya Homes <no-reply@punyahomes.invalid>",
      AGENT_NOTIFICATION_EMAIL: undefined,
      DATABASE_POOL_MAX: 1,
      NODE_ENV: undefined,
      SITE_URL: undefined,
    });
  });

  test("SITE_URL must be a URL", () => {
    expect(issuesOf({ SITE_URL: "not a url" }).join(" ")).toContain("SITE_URL");
    expect(parseEnv({ SITE_URL: "https://demo.example.app" }).SITE_URL).toBe("https://demo.example.app");
  });

  test("EMAIL_PROVIDER defaults to file only on the dev server (next dev) in development mode", () => {
    expect(parseEnv({ NODE_ENV: "development" }).EMAIL_PROVIDER).toBe("file");
    // The hosted family demo: APP_MODE=development on a production server.
    expect(parseEnv({ NODE_ENV: "production" }).EMAIL_PROVIDER).toBe("none");
    expect(parseEnv({ NODE_ENV: "test" }).EMAIL_PROVIDER).toBe("none");
    expect(parseEnv({ APP_MODE: "production", NODE_ENV: "development" }).EMAIL_PROVIDER).toBe("none");
    expect(parseEnv({ NODE_ENV: "production" }).NODE_ENV).toBe("production");
  });

  test("DATABASE_POOL_MAX: 1 in development, driver default in production, explicit value wins", () => {
    expect(parseEnv({ APP_MODE: "production" }).DATABASE_POOL_MAX).toBeUndefined();
    expect(parseEnv({ DATABASE_POOL_MAX: "4" }).DATABASE_POOL_MAX).toBe(4);
    expect(parseEnv({ APP_MODE: "production", DATABASE_POOL_MAX: "10" }).DATABASE_POOL_MAX).toBe(10);
    expect(issuesOf({ DATABASE_POOL_MAX: "0" }).join(" ")).toContain("DATABASE_POOL_MAX");
    expect(issuesOf({ DATABASE_POOL_MAX: "1.5" }).join(" ")).toContain("DATABASE_POOL_MAX");
  });

  test("EMAIL_PROVIDER defaults by mode and can be set explicitly", () => {
    expect(parseEnv({ APP_MODE: "production" }).EMAIL_PROVIDER).toBe("none");
    expect(parseEnv({ APP_MODE: "production", EMAIL_PROVIDER: "file" }).EMAIL_PROVIDER).toBe("file");
    expect(issuesOf({ AGENT_NOTIFICATION_EMAIL: "nope" }).join(" ")).toContain("AGENT_NOTIFICATION_EMAIL");
  });

  test("mock simulation values are parsed and range-checked", () => {
    expect(parseEnv({ MOCK_LATENCY_MS: "250", MOCK_FAILURE_RATE: "0.5" })).toMatchObject({
      MOCK_LATENCY_MS: 250,
      MOCK_FAILURE_RATE: 0.5,
    });
    expect(issuesOf({ MOCK_FAILURE_RATE: "2" }).join(" ")).toContain("MOCK_FAILURE_RATE");
    expect(issuesOf({ MOCK_LATENCY_MS: "-1" }).join(" ")).toContain("MOCK_LATENCY_MS");
  });

  test("boolean flag accepts exact 'true'", () => {
    expect(parseEnv({ LAUNCH_APPROVED: "true" }).LAUNCH_APPROVED).toBe(true);
  });

  test("empty boolean flag is false", () => {
    expect(parseEnv({ LAUNCH_APPROVED: "" }).LAUNCH_APPROVED).toBe(false);
  });

  test.each(["TRUE", "yes", "1"])("boolean flag rejects %s loudly", (value) => {
    expect(issuesOf({ LAUNCH_APPROVED: value }).join(" ")).toContain("LAUNCH_APPROVED");
  });

  test("unknown APP_MODE is rejected", () => {
    expect(issuesOf({ APP_MODE: "prod" }).join(" ")).toContain("APP_MODE");
  });

  test("short site password is rejected", () => {
    expect(issuesOf({ SITE_ACCESS_PASSWORD: "short" }).join(" ")).toContain(
      "SITE_ACCESS_PASSWORD",
    );
  });

  test("empty site password means unset", () => {
    expect(parseEnv({ SITE_ACCESS_PASSWORD: "" }).SITE_ACCESS_PASSWORD).toBeUndefined();
  });

  test("short TOKEN_SIGNING_SECRET is rejected", () => {
    expect(issuesOf({ TOKEN_SIGNING_SECRET: "short" }).join(" ")).toContain("TOKEN_SIGNING_SECRET");
  });

  test("TOKEN_SIGNING_SECRET of 32+ chars is accepted", () => {
    expect(parseEnv({ TOKEN_SIGNING_SECRET: "x".repeat(32) }).TOKEN_SIGNING_SECRET).toBe("x".repeat(32));
  });

  test("every bad key is reported", () => {
    expect(issuesOf({ APP_MODE: "prod", LAUNCH_APPROVED: "yes" })).toHaveLength(2);
  });
});

describe("ADMIN_EMAILS", () => {
  test("ADMIN_EMAILS parses, trims, lowercases and dedupes", () => {
    expect(parseEnv({ ADMIN_EMAILS: " Admin@Example.test, admin@example.test ,b@example.test" }).ADMIN_EMAILS)
      .toEqual(["admin@example.test", "b@example.test"]);
    expect(parseEnv({}).ADMIN_EMAILS).toEqual([]);
    expect(parseEnv({ ADMIN_EMAILS: "" }).ADMIN_EMAILS).toEqual([]);
  });

  test("ADMIN_EMAILS rejects a non-email entry", () => {
    expect(() => parseEnv({ ADMIN_EMAILS: "admin@example.test,nope" })).toThrow(/ADMIN_EMAILS/);
  });
});
