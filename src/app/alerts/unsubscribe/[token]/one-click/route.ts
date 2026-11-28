import { unsubscribeOne } from "@/server/alerts/manage";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getSigningSecret } from "@/server/security/form-token";

/**
 * RFC 8058 one-click unsubscribe: mail apps POST `List-Unsubscribe=One-Click` here from the
 * List-Unsubscribe header. Answers 200 with no body even for a bad link, so it reveals nothing.
 */
export async function POST(_request: Request, ctx: RouteContext<"/alerts/unsubscribe/[token]/one-click">) {
  const { token } = await ctx.params;
  try {
    await unsubscribeOne(getDb(), token, getSigningSecret(getEnv()), new Date());
  } catch (err) {
    console.error("One-click unsubscribe failed", err instanceof Error ? err.name : "unknown error");
    return new Response(null, { status: 500 });
  }
  return new Response(null, { status: 200 });
}

/** Link previews and scanners GET links; a GET must never unsubscribe. */
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
