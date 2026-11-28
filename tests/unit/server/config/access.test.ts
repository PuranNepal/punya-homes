import { describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { assertStartupConfig, decideAccess, resolveAccess } from "@/server/config/access";
import { parseEnv, type AppEnv } from "@/server/config/env";

const defaults = parseEnv({});
const complete = {
  ...SITE_DEFAULTS,
  brokeragePhone: "(615) 555-0100",
  idxDisclaimerText: "IDX disclaimer",
};
const publicEnv: AppEnv = {
  ...defaults,
  APP_MODE: "production",
  PROPERTY_DATA_PROVIDER: "authorized_idx",
  IDX_INTEGRATION_KIND: "api",
  IDX_AUTHORIZATION_CONFIRMED: true,
  PUBLIC_ACCESS: "public",
  LAUNCH_APPROVED: true,
  TOKEN_SIGNING_SECRET: "s".repeat(32),
};
const basic = (password: string) => {
  const bytes = new TextEncoder().encode(`anyone:${password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
};

describe("resolveAccess", () => {
  test("defaults resolve private with reasons", () => {
    const r = resolveAccess(defaults, SITE_DEFAULTS);
    expect(r.isPublic).toBe(false);
    expect(r.reasons).toContain("PUBLIC_ACCESS is not public");
    expect(r.reasons).toContain("Missing setting: brokeragePhone");
  });

  test("fully approved config resolves public", () => {
    expect(resolveAccess(publicEnv, complete)).toEqual({ isPublic: true, reasons: [] });
  });

  test("mock provider keeps the site private", () => {
    const r = resolveAccess({ ...publicEnv, PROPERTY_DATA_PROVIDER: "mock" }, complete);
    expect(r).toEqual({ isPublic: false, reasons: ["PROPERTY_DATA_PROVIDER is mock"] });
  });

  test("each unmet condition adds one reason", () => {
    const r = resolveAccess({ ...publicEnv, APP_MODE: "development", LAUNCH_APPROVED: false }, complete);
    expect(r.reasons).toEqual(["APP_MODE is not production", "LAUNCH_APPROVED is not true"]);
  });
});

describe("assertStartupConfig", () => {
  test("a production server needs SITE_URL for links in emails", () => {
    const prodServer: AppEnv = { ...defaults, NODE_ENV: "production", TOKEN_SIGNING_SECRET: "s".repeat(32) };
    expect(() => assertStartupConfig(prodServer)).toThrow(/SITE_URL/);
    expect(() => assertStartupConfig({ ...prodServer, SITE_URL: "https://demo.example.app" })).not.toThrow();
  });

  test("authorized_idx is refused while the adapter is unimplemented", () => {
    expect(() => assertStartupConfig(publicEnv)).toThrow(/not implemented/);
  });

  test("authorized_idx without confirmation is refused", () => {
    expect(() =>
      assertStartupConfig({ ...publicEnv, IDX_AUTHORIZATION_CONFIRMED: false }),
    ).toThrow(/IDX_AUTHORIZATION_CONFIRMED/);
  });

  test("production without TOKEN_SIGNING_SECRET is refused", () => {
    expect(() =>
      assertStartupConfig({ ...defaults, APP_MODE: "production", TOKEN_SIGNING_SECRET: undefined }),
    ).toThrow(/TOKEN_SIGNING_SECRET/);
  });

  test("a production server (NODE_ENV=production) without TOKEN_SIGNING_SECRET is refused, even in development mode", () => {
    expect(() =>
      assertStartupConfig({ ...defaults, APP_MODE: "development", NODE_ENV: "production", TOKEN_SIGNING_SECRET: undefined }),
    ).toThrow(/TOKEN_SIGNING_SECRET/);
    expect(() =>
      assertStartupConfig({ ...defaults, NODE_ENV: "production", TOKEN_SIGNING_SECRET: "s".repeat(32), SITE_URL: "https://demo.example.app" }),
    ).not.toThrow();
  });

  test("mock provider starts", () => {
    expect(() => assertStartupConfig(defaults)).not.toThrow();
  });
});

describe("decideAccess", () => {
  const priv = resolveAccess(defaults, SITE_DEFAULTS);
  const withPw = { ...defaults, SITE_ACCESS_PASSWORD: "family-demo-2026" };

  test("localhost without password is allowed with noindex", () => {
    expect(decideAccess({ host: "localhost:3000", authorization: null, devServer: true }, defaults, priv)).toEqual({
      action: "allow",
      headers: { "X-Robots-Tag": "noindex, nofollow" },
    });
  });

  test.each(["127.0.0.1:3000", "[::1]:3000"])("%s counts as local", (host) => {
    expect(decideAccess({ host, authorization: null, devServer: true }, defaults, priv).action).toBe("allow");
  });

  test("production server never skips the password, even for a localhost Host header", () => {
    expect(
      decideAccess({ host: "localhost:3000", authorization: null, devServer: false }, defaults, priv),
    ).toEqual({ action: "misconfigured" });
  });

  test("non-ASCII password can be entered", () => {
    const env = { ...defaults, SITE_ACCESS_PASSWORD: "नेपाल-घर-2026" };
    const d = decideAccess(
      { host: "demo.example.app", authorization: basic("नेपाल-घर-2026"), devServer: false },
      env,
      priv,
    );
    expect(d.action).toBe("allow");
  });

  test("deployed host without password is misconfigured", () => {
    expect(
      decideAccess({ host: "demo.example.app", authorization: null, devServer: true }, defaults, priv),
    ).toEqual({ action: "misconfigured" });
  });

  test("correct password is allowed", () => {
    const d = decideAccess(
      { host: "demo.example.app", authorization: basic("family-demo-2026"), devServer: true },
      withPw,
      priv,
    );
    expect(d).toEqual({ action: "allow", headers: { "X-Robots-Tag": "noindex, nofollow" } });
  });

  test("wrong password is challenged", () => {
    const d = decideAccess({ host: "demo.example.app", authorization: basic("nope"), devServer: true }, withPw, priv);
    expect(d).toEqual({ action: "challenge" });
  });

  test("missing credentials are challenged, even on localhost", () => {
    expect(decideAccess({ host: "localhost:3000", authorization: null, devServer: true }, withPw, priv)).toEqual({
      action: "challenge",
    });
  });

  test("malformed credentials are challenged without throwing", () => {
    const d = decideAccess({ host: "demo.example.app", authorization: "Basic %%%", devServer: true }, withPw, priv);
    expect(d).toEqual({ action: "challenge" });
  });

  test("public access sends no noindex header", () => {
    const pub = resolveAccess(publicEnv, complete);
    expect(decideAccess({ host: "punyahomes.example", authorization: null, devServer: true }, publicEnv, pub)).toEqual({
      action: "allow",
      headers: {},
    });
  });
});
