import { NextResponse, type NextRequest } from "next/server";
import { decideAccess, resolveAccess } from "@/server/config/access";
import { getEnv } from "@/server/config/env";
import { getSiteSettings } from "@/server/settings/settings-store";

/**
 * Private-preview gate. Runs on every request (pages, assets, images).
 * Reads the live settings (admin overrides over the defaults), cached for 30 seconds. If the
 * database cannot be read, the defaults apply and the site stays private.
 */
export async function proxy(request: NextRequest) {
  const env = getEnv();
  const decision = decideAccess(
    {
      host: request.headers.get("host") ?? "",
      authorization: request.headers.get("authorization"),
      // `next start` and hosting platforms always run with NODE_ENV=production.
      devServer: process.env.NODE_ENV === "development",
    },
    env,
    resolveAccess(env, await getSiteSettings()),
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
