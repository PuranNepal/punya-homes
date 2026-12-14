import type { Metadata } from "next";
import { AboutSections } from "@/components/about/AboutSections";
import { getEnv } from "@/server/config/env";
import { getSiteSettings } from "@/server/settings/site-settings";

export const metadata: Metadata = {
  title: "About Punya | Punya Homes",
  description:
    "Punya Nepal, REALTOR® with Realty ONE Group Music City, helps buyers find homes across Middle Tennessee.",
};

export default async function AboutPage() {
  const settings = await getSiteSettings();
  return <AboutSections settings={settings} showPlaceholders={getEnv().APP_MODE === "development"} />;
}
