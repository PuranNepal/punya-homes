import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";
import { ACCESSIBILITY_SECTIONS, LEGAL_REVIEW_NOTICE } from "@/content/legal";

export const metadata: Metadata = {
  title: "Accessibility | Punya Homes",
  description: "How the Punya Homes website is built to be usable by everyone, and how to report a problem.",
};

export default async function AccessibilityPage() {
  return <ContentPage title="Accessibility" notice={LEGAL_REVIEW_NOTICE} sections={ACCESSIBILITY_SECTIONS} />;
}
