import Link from "next/link";
import type { SiteSettings } from "@/server/settings/site-settings";

/** requires broker/legal review */
export function ConsentNotice({ settings }: { settings: Pick<SiteSettings, "agentLicensedName" | "brokerageName"> }) {
  return (
    <p className="text-sm text-gray-700">
      By sending this form, you agree that {settings.agentLicensedName} of {settings.brokerageName} may contact you
      about your request by email or phone. We do not sell your information. See our{" "}
      <Link href="/privacy" className="underline">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
