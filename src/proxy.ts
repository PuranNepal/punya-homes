import { NextResponse, type NextRequest } from "next/server";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { decideAccess, resolveAccess } from "@/server/config/access";
import { getEnv } from "@/server/config/env";

/**
 * Private-preview gate. Runs on every request (pages, assets, images).
 * Phase 1 uses default settings; Phase 6 passes cached admin-edited settings.
 */
export function proxy(request: NextRequest) {
  const env = getEnv();
  const decision = decideAccess(
    {
      host: request.headers.get("host") ?? "",
      authorization: request.headers.get("authorization"),
      // `next start` and hosting platforms always run with NODE_ENV=production.
      devServer: process.env.NODE_ENV === "development",
    },
    env,
    resolveAccess(env, SITE_DEFAULTS),
  );

  switch (decision.action) {
    case "allow": {
      const response = NextResponse.next();
      for (const [key, value] of Object.entries(decision.headers)) {
        response.headers.set(key, value);
      }
      return response;
    }
    case "challenge":
      return new NextResponse("Authentication required.", {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="Punya Homes Preview", charset="UTF-8"',
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    case "misconfigured":
      return new NextResponse("Site access password is not configured.", {
        status: 503,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      });
  }
}

export const config = {
  matcher: "/:path*",
};
