// Pure module (no `server-only`): imported by the proxy, instrumentation, and tests.
import type { SiteSettings } from "@/config/site-defaults";
import { missingPublicSettings } from "@/server/settings/site-settings";
import type { AppEnv } from "./env";

export type AccessResolution = { isPublic: boolean; reasons: string[] };

export type AccessDecision =
  | { action: "allow"; headers: Record<string, string> }
  | { action: "challenge" }
  | { action: "misconfigured" };

export class StartupConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StartupConfigError";
  }
}

const NOINDEX = { "X-Robots-Tag": "noindex, nofollow" };
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The site is public only when every launch condition holds. Each failure adds one reason. */
export function resolveAccess(env: AppEnv, settings: SiteSettings): AccessResolution {
  const reasons: string[] = [];
  if (env.PUBLIC_ACCESS !== "public") reasons.push("PUBLIC_ACCESS is not public");
  if (env.APP_MODE !== "production") reasons.push("APP_MODE is not production");
  if (!env.LAUNCH_APPROVED) reasons.push("LAUNCH_APPROVED is not true");
  if (env.PROPERTY_DATA_PROVIDER === "mock") reasons.push("PROPERTY_DATA_PROVIDER is mock");
  for (const key of missingPublicSettings(settings)) reasons.push(`Missing setting: ${key}`);
  return { isPublic: reasons.length === 0, reasons };
}

/** Refuses to start with a configuration that must never run. */
export function assertStartupConfig(env: AppEnv): void {
  if (env.APP_MODE === "production" && !env.TOKEN_SIGNING_SECRET) {
    throw new StartupConfigError(
      "APP_MODE=production requires TOKEN_SIGNING_SECRET (at least 32 characters).",
    );
  }
  // A production server (`next start`), e.g. a hosted demo with APP_MODE=development, never uses the
  // public development-only signing secret.
  if (env.NODE_ENV === "production" && !env.TOKEN_SIGNING_SECRET) {
    throw new StartupConfigError(
      "A production server (NODE_ENV=production) requires TOKEN_SIGNING_SECRET (at least 32 characters), even with APP_MODE=development.",
    );
  }
  if (env.NODE_ENV === "production" && !env.SITE_URL) {
    throw new StartupConfigError(
      "A production server (NODE_ENV=production) requires SITE_URL (the public address used for links in emails).",
    );
  }
  if (env.PROPERTY_DATA_PROVIDER !== "authorized_idx") return;
  if (!env.IDX_AUTHORIZATION_CONFIRMED) {
    throw new StartupConfigError(
      "PROPERTY_DATA_PROVIDER=authorized_idx requires IDX_AUTHORIZATION_CONFIRMED=true (after broker approval and Realtracs authorization).",
    );
  }
  if (!env.IDX_INTEGRATION_KIND) {
    throw new StartupConfigError(
      "PROPERTY_DATA_PROVIDER=authorized_idx requires IDX_INTEGRATION_KIND=api|widget.",
    );
  }
  throw new StartupConfigError(
    "Authorized IDX adapter is not implemented. See IDX_INTEGRATION.md before enabling authorized_idx.",
  );
}

function stripPort(host: string): string {
  if (host.startsWith("[")) return host.slice(0, host.indexOf("]") + 1);
  return host.split(":")[0] ?? "";
}

function passwordFromBasic(authorization: string | null): string | null {
  if (!authorization?.startsWith("Basic ")) return null;
  try {
    const binary = atob(authorization.slice("Basic ".length).trim());
    // Browsers send UTF-8 credentials (we advertise charset="UTF-8"); atob yields Latin-1 bytes.
    const decoded = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    const sep = decoded.indexOf(":");
    return sep === -1 ? null : decoded.slice(sep + 1);
  } catch {
    return null;
  }
}

/** Compares without exiting early on the first differing character. */
function safeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * Private-preview gate used by the proxy for every request.
 * Passwordless access is allowed only on the local dev server (`next dev`) for a loopback host.
 * The Host header is client- and proxy-controlled, so it is never trusted on its own.
 */
export function decideAccess(
  input: { host: string; authorization: string | null; devServer: boolean },
  env: AppEnv,
  access: AccessResolution,
): AccessDecision {
  if (access.isPublic) return { action: "allow", headers: {} };

  const password = env.SITE_ACCESS_PASSWORD;
  if (!password) {
    return input.devServer && LOCAL_HOSTS.has(stripPort(input.host).toLowerCase())
      ? { action: "allow", headers: { ...NOINDEX } }
      : { action: "misconfigured" };
  }

  const supplied = passwordFromBasic(input.authorization);
  if (supplied !== null && safeEqual(supplied, password)) {
    return { action: "allow", headers: { ...NOINDEX } };
  }
  return { action: "challenge" };
}
