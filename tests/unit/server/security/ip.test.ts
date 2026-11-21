import { describe, expect, test } from "vitest";
import { clientIp, hashIp } from "@/server/security/ip";

describe("clientIp", () => {
  test("takes the first X-Forwarded-For entry", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }))).toBe("203.0.113.9");
  });
  test("falls back to X-Real-IP", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe("198.51.100.4");
  });
  test("no headers gives null", () => {
    expect(clientIp(new Headers())).toBeNull();
  });
});

describe("hashIp", () => {
  const secret = "a".repeat(32);
  test("is deterministic", () => {
    expect(hashIp("203.0.113.9", secret)).toBe(hashIp("203.0.113.9", secret));
  });
  test("null gives null", () => {
    expect(hashIp(null, secret)).toBeNull();
  });
  test("does not contain the raw ip and is 32 chars", () => {
    const h = hashIp("203.0.113.9", secret);
    expect(h).toHaveLength(32);
    expect(h).not.toContain("203.0.113.9");
  });
});
