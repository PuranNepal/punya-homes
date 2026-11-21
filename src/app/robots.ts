import type { MetadataRoute } from "next";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { resolveAccess } from "@/server/config/access";
import { getEnv } from "@/server/config/env";

// Read at request time so the same build works privately and publicly.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const access = resolveAccess(getEnv(), SITE_DEFAULTS);
  return access.isPublic
    ? { rules: { userAgent: "*", allow: "/" } }
    : { rules: { userAgent: "*", disallow: "/" } };
}
