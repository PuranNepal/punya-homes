import type { Metadata } from "next";
import { IdxStatusPanel } from "@/components/admin/IdxStatusPanel";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { requireAdmin } from "@/server/admin/session";
import { getEnv } from "@/server/config/env";
import { resolveAccess } from "@/server/config/access";
import { toEditable } from "@/server/settings/settings-schema";
import { getSiteSettings } from "@/server/settings/settings-store";
import { saveSettingsAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getSiteSettings();
  const env = getEnv();
  const access = resolveAccess(env, settings);
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Website settings</h1>
      <p className="mt-2 max-w-2xl text-sm text-charcoal">
        Changes appear on the site within about 30 seconds. Consent and privacy-notice wording is not edited here; it
        stays in code until broker review settles it.
      </p>
      <div className="mt-6 space-y-8">
        <IdxStatusPanel
          env={{
            PROPERTY_DATA_PROVIDER: env.PROPERTY_DATA_PROVIDER,
            IDX_INTEGRATION_KIND: env.IDX_INTEGRATION_KIND,
            IDX_AUTHORIZATION_CONFIRMED: env.IDX_AUTHORIZATION_CONFIRMED,
          }}
          access={access}
        />
        <SettingsForm initial={toEditable(settings)} action={saveSettingsAction} />
      </div>
    </>
  );
}
