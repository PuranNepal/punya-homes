import type { Metadata } from "next";
import { ManageLinkForm } from "@/components/alerts/ManageLinkForm";
import { Container } from "@/components/ui/Container";
import { getEnv } from "@/server/config/env";
import { getSigningSecret, issueFormToken } from "@/server/security/form-token";

export const metadata: Metadata = {
  title: "Manage your home alerts | Punya Homes",
  robots: { index: false },
};

export const dynamic = "force-dynamic";

export default function RequestManageLinkPage() {
  const token = issueFormToken(getSigningSecret(getEnv()), new Date());
  return (
    <Container className="py-16">
      <div className="max-w-xl space-y-6">
        <h1 className="text-3xl font-semibold">Manage your home alerts</h1>
        <p>Enter the email you used to save a search. We&apos;ll send you a link to change, pause, or stop your alerts.</p>
        <ManageLinkForm initialToken={token} />
      </div>
    </Container>
  );
}
