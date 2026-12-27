import type { Metadata } from "next";
import { SavedHomesView } from "@/components/saved/SavedHomesView";
import { Container } from "@/components/ui/Container";
import { getEnv } from "@/server/config/env";
import { getSigningSecret, issueFormToken } from "@/server/security/form-token";
import { getSiteSettings } from "@/server/settings/settings-store";

export const metadata: Metadata = {
  title: "Saved homes | Punya Homes",
  robots: { index: false },
};

export default async function SavedPage() {
  const settings = await getSiteSettings();
  const initialToken = issueFormToken(getSigningSecret(getEnv()), new Date());
  return (
    <Container className="py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Saved homes</h1>
      <SavedHomesView
        sendForm={{
          initialToken,
          settings: { agentLicensedName: settings.agentLicensedName, brokerageName: settings.brokerageName },
        }}
      />
    </Container>
  );
}
