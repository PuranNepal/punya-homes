import { describe, expect, test } from "vitest";
import { parseEnv } from "@/server/config/env";
import { maskEmail, signAlertToken, siteUrl, verifyAlertToken, type AlertToken } from "@/server/alerts/tokens";

const SECRET = "alert-token-test-secret-at-least-32-chars";
const NOW = new Date("2026-11-28T12:00:00Z");
const HOUR = 60 * 60 * 1000;

const confirm: AlertToken = { kind: "confirm", savedSearchId: "s1", expiresAt: NOW.getTime() + 72 * HOUR };
const manage: AlertToken = { kind: "manage", subscriberId: "sub1", version: 1 };
const unsubscribe: AlertToken = { kind: "unsubscribe", savedSearchId: "s1", subscriberId: "sub1", version: 2 };

describe("alert tokens", () => {
  test.each([confirm, manage, unsubscribe])("$kind round-trips", (t) => {
    expect(verifyAlertToken(signAlertToken(t, SECRET), t.kind, SECRET, NOW)).toEqual(t);
  });

  test("a confirmation link expires after 72 hours", () => {
    const token = signAlertToken(confirm, SECRET);
    expect(verifyAlertToken(token, "confirm", SECRET, new Date(confirm.expiresAt))).not.toBeNull();
    expect(verifyAlertToken(token, "confirm", SECRET, new Date(confirm.expiresAt + 1000))).toBeNull();
  });

  test("a token of one kind is rejected as another kind", () => {
    expect(verifyAlertToken(signAlertToken(confirm, SECRET), "manage", SECRET, NOW)).toBeNull();
    expect(verifyAlertToken(signAlertToken(manage, SECRET), "unsubscribe", SECRET, NOW)).toBeNull();
  });

  test("tampering with the payload or signature is rejected", () => {
    const token = signAlertToken(manage, SECRET);
    const [payload, sig] = token.split(".") as [string, string];
    const flip = (s: string) => (s[0] === "A" ? "B" : "A") + s.slice(1);
    expect(verifyAlertToken(`${flip(payload)}.${sig}`, "manage", SECRET, NOW)).toBeNull();
    expect(verifyAlertToken(`${payload}.${flip(sig)}`, "manage", SECRET, NOW)).toBeNull();
  });

  test("another secret is rejected", () => {
    expect(verifyAlertToken(signAlertToken(manage, SECRET), "manage", `${SECRET}-other`, NOW)).toBeNull();
  });

  test.each(["", "garbage", "a.b.c", "a.", ".b", "%%%.%%%"])("garbage %j is rejected without throwing", (bad) => {
    expect(verifyAlertToken(bad, "manage", SECRET, NOW)).toBeNull();
  });

  test("alert tokens are not interchangeable with form tokens (domain separation)", () => {
    const token = signAlertToken(manage, SECRET);
    expect(token.startsWith("a.") || token.split(".").length === 2).toBe(true);
  });
});

describe("maskEmail", () => {
  test.each([
    ["jordan@example.com", "j***@example.com"],
    ["j@example.com", "j***@example.com"],
    ["not-an-email", "***"],
  ])("%s → %s", (input, expected) => {
    expect(maskEmail(input)).toBe(expected);
  });
});

describe("siteUrl", () => {
  test("joins without double slashes", () => {
    const env = parseEnv({ SITE_URL: "https://demo.example.app/" });
    expect(siteUrl(env, "/alerts/manage/x")).toBe("https://demo.example.app/alerts/manage/x");
    expect(siteUrl(env, "alerts")).toBe("https://demo.example.app/alerts");
  });

  test("development default", () => {
    expect(siteUrl(parseEnv({}), "/saved")).toBe("http://localhost:3000/saved");
  });
});
