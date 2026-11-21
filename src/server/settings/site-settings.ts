// Pure module: imported by the proxy and by tests.
import { SITE_DEFAULTS, type SiteSettings } from "@/config/site-defaults";

export type { SiteSettings };

export type RequiredPublicSetting =
  | "brokerageName"
  | "brokeragePhone"
  | "agentLicensedName"
  | "idxDisclaimerText";

const REQUIRED_FOR_PUBLIC: RequiredPublicSetting[] = [
  "brokerageName",
  "brokeragePhone",
  "agentLicensedName",
  "idxDisclaimerText",
];

/** Phase 1: typed defaults. Phase 6 layers admin-edited values from the database on top. */
export async function getSiteSettings(): Promise<SiteSettings> {
  return SITE_DEFAULTS;
}

/** Settings that must be non-blank before the site may be public. */
export function missingPublicSettings(s: SiteSettings): RequiredPublicSetting[] {
  return REQUIRED_FOR_PUBLIC.filter((key) => {
    const value = s[key];
    return value === null || value.trim() === "";
  });
}
