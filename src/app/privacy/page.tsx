import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";
import { LEGAL_REVIEW_NOTICE, PRIVACY_SECTIONS } from "@/content/legal";

export const metadata: Metadata = {
  title: "Privacy Policy | Punya Homes",
  description: "What information Punya Homes collects, how it is used, and how to ask for it to be deleted.",
};

export default async function PrivacyPage() {
  return <ContentPage title="Privacy Policy" notice={LEGAL_REVIEW_NOTICE} sections={PRIVACY_SECTIONS} />;
}
