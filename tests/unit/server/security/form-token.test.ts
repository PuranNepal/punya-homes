import { describe, expect, test } from "vitest";
import { issueFormToken, verifyFormToken } from "@/server/security/form-token";

const secret = "a".repeat(32);
const t0 = new Date("2026-01-01T00:00:00Z");
const after = (ms: number) => new Date(t0.getTime() + ms);

describe("form tokens", () => {
  test("verifies after 3 seconds", () => {
    const r = verifyFormToken(issueFormToken(secret, t0), secret, after(3000));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.nonce.length).toBeGreaterThan(0);
  });

  test("at 2 seconds it is too_fast", () => {
    expect(verifyFormToken(issueFormToken(secret, t0), secret, after(2000))).toEqual({
      ok: false,
      reason: "too_fast",
    });
  });

  test("after 25 hours it is expired", () => {
    expect(verifyFormToken(issueFormToken(secret, t0), secret, after(25 * 3600_000))).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  test("a flipped character is invalid", () => {
    const token = issueFormToken(secret, t0);
    const i = token.length - 3;
    const flipped = token.slice(0, i) + (token[i] === "A" ? "B" : "A") + token.slice(i + 1);
    expect(verifyFormToken(flipped, secret, after(3000))).toEqual({ ok: false, reason: "invalid" });
  });

  test("a token signed with another secret is invalid", () => {
    const token = issueFormToken("b".repeat(32), t0);
    expect(verifyFormToken(token, secret, after(3000))).toEqual({ ok: false, reason: "invalid" });
  });

  test("garbage is invalid", () => {
    expect(verifyFormToken("nonsense", secret, after(3000))).toEqual({ ok: false, reason: "invalid" });
  });

  test("two tokens have different nonces", () => {
    const a = verifyFormToken(issueFormToken(secret, t0), secret, after(3000));
    const b = verifyFormToken(issueFormToken(secret, t0), secret, after(3000));
    expect(a.ok && b.ok && a.nonce !== b.nonce).toBe(true);
  });
});
