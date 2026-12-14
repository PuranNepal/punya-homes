import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";
import { LEGAL_REVIEW_NOTICE, TERMS_SECTIONS } from "@/content/legal";

export const metadata: Metadata = {
  title: "Terms of Use | Punya Homes",
  description: "The terms for using the Punya Homes website.",
};

export default async function TermsPage() {
  return <ContentPage title="Terms of Use" notice={LEGAL_REVIEW_NOTICE} sections={TERMS_SECTIONS} />;
}
