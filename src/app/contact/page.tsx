import type { Metadata } from "next";
import Link from "next/link";
import { ToConfirm } from "@/components/compliance/ToConfirm";
import { FormTabs, type FormTab } from "@/components/inquiry/FormTabs";
import { Container } from "@/components/ui/Container";
import { telHref } from "@/lib/phone";
import { getEnv } from "@/server/config/env";
import { getSigningSecret, issueFormToken } from "@/server/security/form-token";
import { getSiteSettings } from "@/server/settings/settings-store";

export const metadata: Metadata = {
  title: "Contact Punya | Punya Homes",
  description: "Send Punya Nepal a message or request a buyer consultation.",
};

const TABS: FormTab[] = [
  { id: "contact", label: "Send a Message", kind: "contact" },
  { id: "consultation", label: "Request a Buyer Consultation", kind: "consultation" },
];

export default async function ContactPage({ searchParams }: PageProps<"/contact">) {
  const { type } = await searchParams;
  const active = type === "consultation" ? "consultation" : "contact";
  const settings = await getSiteSettings();
  const env = getEnv();
  const showPlaceholders = env.APP_MODE === "development";
  const token = issueFormToken(getSigningSecret(env), new Date());

  return (
    <Container className="py-12">
      <h1 className="text-4xl font-semibold sm:text-5xl">Contact Punya</h1>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <FormTabs tabs={TABS} active={active} param="type" token={token} settings={settings} />
        <div className="flex flex-col gap-8">
          <div>
            <h2 className="text-xl font-semibold">Reach Punya directly</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {settings.agentPhone ? (
                <li>
                  <a href={telHref(settings.agentPhone)} className="underline">
                    {settings.agentPhone}
                  </a>
                </li>
              ) : (
                showPlaceholders && (
                  <li>
                    <ToConfirm label="Agent phone" />
                  </li>
                )
              )}
              {settings.agentEmail ? (
                <li>
                  <a href={`mailto:${settings.agentEmail}`} className="underline">
                    {settings.agentEmail}
                  </a>
                </li>
              ) : (
                showPlaceholders && (
                  <li>
                    <ToConfirm label="Agent email" />
                  </li>
                )
              )}
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-semibold">Serving Middle Tennessee</h2>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1">
              {settings.markets.map((m) => (
                <li key={m.slug}>
                  <Link href={`/homes-for-sale/${m.slug}`} className="underline">
                    {m.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Container>
  );
}
