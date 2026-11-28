import type { Metadata } from "next";
import { InvalidLink } from "@/components/alerts/InvalidLink";
import { UnsubscribeForm } from "@/components/alerts/UnsubscribeForm";
import { Container } from "@/components/ui/Container";
import { findSearchForUnsubscribe } from "@/server/alerts/manage";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getSigningSecret } from "@/server/security/form-token";

export const metadata: Metadata = {
  title: "Unsubscribe | Punya Homes",
  referrer: "no-referrer",
  robots: { index: false },
};

/** Opening this page changes nothing; only the button unsubscribes. */
export default async function UnsubscribePage({ params }: PageProps<"/alerts/unsubscribe/[token]">) {
  const { token } = await params;
  let search: Awaited<ReturnType<typeof findSearchForUnsubscribe>> = null;
  try {
    search = await findSearchForUnsubscribe(getDb(), token, getSigningSecret(getEnv()), new Date());
  } catch (err) {
    console.error("Unsubscribe page lookup failed", err instanceof Error ? err.name : "unknown error");
  }
  if (!search) return <InvalidLink />;

  return (
    <Container className="py-16">
      <div className="max-w-xl space-y-6">
        <h1 className="text-3xl font-semibold">Unsubscribe from home alerts</h1>
        {search.deletedAt ? (
          <p role="status" className="text-xl font-semibold text-navy-900">
            You&apos;ve been unsubscribed from &quot;{search.name}&quot;.
          </p>
        ) : (
          <>
            <p>
              Stop emails for <strong>{search.name}</strong>?
            </p>
            <UnsubscribeForm token={token} />
          </>
        )}
      </div>
    </Container>
  );
}
