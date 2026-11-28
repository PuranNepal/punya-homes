// Pure module (no `server-only`) so command-line scripts (tsx) can use it. Never import from client code.
import { isDevServer, type AppEnv } from "@/server/config/env";

const DEV_ONLY_SIGNING_SECRET = "punya-homes-dev-only-signing-secret-not-for-production";
let warned = false;

/**
 * Env secret; on the local dev server only (`next dev`, APP_MODE=development), a fixed dev constant
 * with a one-time warning. Everywhere else, including a hosted demo, the secret is required.
 */
export function getSigningSecret(env: AppEnv): string {
  if (env.TOKEN_SIGNING_SECRET) return env.TOKEN_SIGNING_SECRET;
  if (!isDevServer(env)) {
    throw new Error("TOKEN_SIGNING_SECRET is required (at least 32 characters) outside the local dev server.");
  }
  if (!warned) {
    warned = true;
    console.warn("TOKEN_SIGNING_SECRET is not set; using an insecure development-only secret.");
  }
  return DEV_ONLY_SIGNING_SECRET;
}

