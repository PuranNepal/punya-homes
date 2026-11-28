// Pure module (no `server-only`) so integration tests and scripts can import it. Never import from
// client components: it signs with the server secret.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { AppEnv } from "@/server/config/env";

/**
 * Signed links for alert emails. Nothing secret is stored: the link carries its own claims plus an
 * HMAC. "Manage" and "unsubscribe" links never expire (a subscriber's tokenVersion revokes them);
 * confirmation links expire after 72 hours. Alert tokens are signed under their own domain prefix,
 * so they can never be confused with form tokens signed by the same secret.
 */
export type AlertToken =
  | { kind: "confirm"; savedSearchId: string; expiresAt: number }
  | { kind: "manage"; subscriberId: string; version: number }
  | { kind: "unsubscribe"; savedSearchId: string; subscriberId: string; version: number };

export const CONFIRM_LINK_TTL_MS = 72 * 60 * 60 * 1000;
const DOMAIN = "punya-alert-token:v1:";

function mac(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(DOMAIN + payload).digest();
}

export function signAlertToken(token: AlertToken, secret: string): string {
  const payload = Buffer.from(JSON.stringify(token)).toString("base64url");
  return `${payload}.${mac(payload, secret).toString("base64url")}`;
}

function isAlertToken(value: unknown, expected: AlertToken["kind"]): value is AlertToken {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  const str = (k: string) => typeof v[k] === "string" && (v[k] as string).length > 0 && (v[k] as string).length <= 100;
  const int = (k: string) => Number.isSafeInteger(v[k]);
  if (v.kind !== expected) return false;
  switch (expected) {
    case "confirm":
      return str("savedSearchId") && int("expiresAt");
    case "manage":
      return str("subscriberId") && int("version");
    case "unsubscribe":
      return str("savedSearchId") && str("subscriberId") && int("version");
  }
}

/** The token's claims if it is genuine, of the expected kind, and (for confirm) unexpired; otherwise null. Never throws. */
export function verifyAlertToken(
  token: string,
  expected: AlertToken["kind"],
  secret: string,
  now: Date,
): AlertToken | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const [payload, signature] = parts as [string, string];
  const given = Buffer.from(signature, "base64url");
  const wanted = mac(payload, secret);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  let claims: unknown;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isAlertToken(claims, expected)) return null;
  if (claims.kind === "confirm" && now.getTime() > claims.expiresAt) return null;
  return claims;
}

/** "jordan@example.com" → "j***@example.com". */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

/** Absolute URL for links in emails. */
export function siteUrl(env: Pick<AppEnv, "SITE_URL">, path: string): string {
  const base = (env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/${path.replace(/^\/+/, "")}`;
}
