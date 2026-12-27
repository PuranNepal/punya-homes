import { NextRequest } from "next/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { proxy } from "@/proxy";
import { __resetEnvCacheForTests } from "@/server/config/env";

vi.mock("@/server/settings/settings-store", () => ({ getSiteSettings: async () => SITE_DEFAULTS }));

function request(host: string, authorization?: string) {
  const headers = new Headers({ host });
  if (authorization) headers.set("authorization", authorization);
  return new NextRequest(`http://${host}/`, { headers });
}

function useEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) vi.stubEnv(k, v);
  __resetEnvCacheForTests();
}

afterEach(() => {
  vi.unstubAllEnvs();
  __resetEnvCacheForTests();
});

describe("proxy (private gate)", () => {
  test("production server with no password refuses a spoofed localhost Host", async () => {
    useEnv({ NODE_ENV: "production", SITE_ACCESS_PASSWORD: "" });
    const res = await proxy(request("localhost:3000"));
    expect(res.status).toBe(503);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  test("dev server on localhost is allowed with noindex", async () => {
    useEnv({ NODE_ENV: "development", SITE_ACCESS_PASSWORD: "" });
    const res = await proxy(request("localhost:3000"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  test("password set: missing credentials get a Basic challenge", async () => {
    useEnv({ NODE_ENV: "production", SITE_ACCESS_PASSWORD: "family-demo-2026" });
    const res = await proxy(request("demo.example.app"));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Basic");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  test("password set: correct credentials pass with noindex", async () => {
    useEnv({ NODE_ENV: "production", SITE_ACCESS_PASSWORD: "family-demo-2026" });
    const res = await proxy(request("demo.example.app", `Basic ${btoa("dad:family-demo-2026")}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });
});
