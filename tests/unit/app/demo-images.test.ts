import { afterEach, describe, expect, test, vi } from "vitest";
import { GET } from "@/app/demo-images/[file]/route";
import { __resetEnvCacheForTests } from "@/server/config/env";

const call = (file: string) =>
  GET(new Request(`http://localhost/demo-images/${file}`), { params: Promise.resolve({ file }) });

afterEach(() => {
  vi.unstubAllEnvs();
  __resetEnvCacheForTests();
});

describe("demo image route", () => {
  test("serves an SVG illustration for a demo listing", async () => {
    const res = await call("demo-0001-1.svg");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(res.headers.get("cache-control")).toMatch(/^private/);
    expect(await res.text()).toContain("Illustration");
  });

  test.each(["nope.svg", "demo-9999-1.svg", "demo-0001-1.png", "demo-0001-0.svg"])(
    "%s is 404",
    async (file) => {
      expect((await call(file)).status).toBe(404);
    },
  );

  test("production never serves demo images", async () => {
    vi.stubEnv("APP_MODE", "production");
    __resetEnvCacheForTests();
    expect((await call("demo-0001-1.svg")).status).toBe(404);
  });
});
