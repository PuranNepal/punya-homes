import "server-only";
import { createHmac } from "node:crypto";

/** First X-Forwarded-For entry, else X-Real-IP. Only meaningful behind a trusted proxy. */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip")?.trim() || null;
}

/** Keyed hash so raw IPs are never stored. */
export function hashIp(ip: string | null, secret: string): string | null {
  if (!ip) return null;
  return createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32);
}
