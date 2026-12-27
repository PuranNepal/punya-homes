import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";
import { FAIR_HOUSING_SECTIONS, LEGAL_REVIEW_NOTICE } from "@/content/legal";
import { getSiteSettings } from "@/server/settings/settings-store";

export const metadata: Metadata = {
  title: "Fair Housing | Punya Homes",
  description: "Punya Homes' commitment to fair housing, and where to raise a concern.",
};

export default async function FairHousingPage() {
  const settings = await getSiteSettings();
  return (
    <ContentPage
      title="Fair Housing"
      notice={LEGAL_REVIEW_NOTICE}
      sections={[{ heading: "Equal Housing Opportunity", body: [settings.fairHousingStatement] }, ...FAIR_HOUSING_SECTIONS]}
    />
  );
}
