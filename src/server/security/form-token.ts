import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
export { getSigningSecret } from "./signing-secret";

const MIN_AGE_MS = 3_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function sign(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(payload).digest();
}

export type TokenCheck =
  | { ok: true; nonce: string }
  | { ok: false; reason: "invalid" | "too_fast" | "expired" };

/** `base64url(JSON{iat,nonce}).base64url(HMAC-SHA256)` */
export function issueFormToken(secret: string, now: Date): string {
  const payload = Buffer.from(
    JSON.stringify({ iat: now.getTime(), nonce: randomBytes(16).toString("base64url") }),
  ).toString("base64url");
  return `${payload}.${sign(payload, secret).toString("base64url")}`;
}

export function verifyFormToken(token: string, secret: string, now: Date): TokenCheck {
  const invalid = { ok: false, reason: "invalid" } as const;
  const parts = token.split(".");
  if (parts.length !== 2) return invalid;
  const [payload, mac] = parts as [string, string];

  const expected = sign(payload, secret);
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return invalid;

  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return invalid;
  }
  if (typeof data !== "object" || data === null) return invalid;
  const { iat, nonce } = data as { iat?: unknown; nonce?: unknown };
  if (typeof iat !== "number" || !Number.isFinite(iat) || typeof nonce !== "string") return invalid;

  const age = now.getTime() - iat;
  if (age < MIN_AGE_MS) return { ok: false, reason: "too_fast" };
  if (age > MAX_AGE_MS) return { ok: false, reason: "expired" };
  return { ok: true, nonce };
}
