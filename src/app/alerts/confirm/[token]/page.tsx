import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmAlertsForm } from "@/components/alerts/ConfirmAlertsForm";
import { InvalidLink } from "@/components/alerts/InvalidLink";
import { Container } from "@/components/ui/Container";
import { findSearchForConfirm } from "@/server/alerts/confirm";
import { signAlertToken } from "@/server/alerts/tokens";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { FREQUENCY_LABEL } from "@/server/email/templates";
import { getSigningSecret } from "@/server/security/form-token";

export const metadata: Metadata = {
  title: "Confirm your home alerts | Punya Homes",
  referrer: "no-referrer",
  robots: { index: false },
};

/** Opening this page (email scanners do it automatically) changes nothing; only the button confirms. */
export default async function ConfirmAlertsPage({ params }: PageProps<"/alerts/confirm/[token]">) {
  const { token } = await params;
  const secret = getSigningSecret(getEnv());
  let search: Awaited<ReturnType<typeof findSearchForConfirm>> = null;
  try {
    search = await findSearchForConfirm(getDb(), token, secret, new Date());
  } catch (err) {
    console.error("Confirm page lookup failed", err instanceof Error ? err.name : "unknown error");
  }
  if (!search) return <InvalidLink />;

  const manage = signAlertToken(
    { kind: "manage", subscriberId: search.subscriberId, version: search.subscriber.tokenVersion },
    secret,
  );

  return (
    <Container className="py-16">
      <div className="max-w-xl">
        <h1 className="text-3xl font-semibold">Confirm your home alerts</h1>
        <dl className="mt-6 space-y-2">
          <div>
            <dt className="text-sm font-medium text-charcoal/80">Search</dt>
            <dd className="text-lg">{search.name}</dd>
          </div>
          <div>
            <dt className="text-sm font-medium text-charcoal/80">How often</dt>
            <dd>{FREQUENCY_LABEL[search.frequency]}</dd>
          </div>
        </dl>
        <div className="mt-8">
          {search.confirmedAt ? (
            <div role="status" className="space-y-4">
              <p className="text-xl font-semibold text-navy-900">Your alerts are on.</p>
              <Link href={`/alerts/manage/${manage}`} className="underline underline-offset-4">
                Manage your alerts
              </Link>
            </div>
          ) : (
            <ConfirmAlertsForm token={token} />
          )}
        </div>
      </div>
    </Container>
  );
}
