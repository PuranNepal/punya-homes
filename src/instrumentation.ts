import { SITE_DEFAULTS } from "@/config/site-defaults";
import { assertStartupConfig, resolveAccess } from "@/server/config/access";
import { getEnv } from "@/server/config/env";

/** Runs once when the server starts. Refuses configurations that must never run. */
export function register(): void {
  const env = getEnv();
  assertStartupConfig(env);

  if (env.PUBLIC_ACCESS === "public") {
    // Startup check on the typed defaults only; the proxy checks the live (database) settings on each request.
    const access = resolveAccess(env, SITE_DEFAULTS);
    if (!access.isPublic) {
      console.warn(
        `[punya-homes] PUBLIC_ACCESS=public requested, but the site stays PRIVATE:\n- ${access.reasons.join("\n- ")}`,
      );
    }
  }
}
