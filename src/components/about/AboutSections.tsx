import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ToConfirm } from "@/components/compliance/ToConfirm";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";
import { telHref } from "@/lib/phone";

// Service descriptions only: no credentials, achievements, statistics, or testimonials.
const REPRESENTATION = [
  "Listening to what you need in a home, your budget, and your timeline.",
  "Finding homes that fit, and setting up showings.",
  "Preparing and negotiating your offer.",
  "Keeping things moving through inspections, appraisal, and closing.",
] as const;

const HOMEBUYING_HELP = [
  "Explaining each step of buying a home in Tennessee in plain language.",
  "Pointing you to the kinds of professionals you may need, such as lenders and home inspectors.",
  "Answering questions about neighborhoods and communities across Middle Tennessee.",
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`about-${title.replace(/\s+/g, "-").toLowerCase()}`} className="border-t border-border pt-8">
      <h2 id={`about-${title.replace(/\s+/g, "-").toLowerCase()}`} className="text-2xl font-semibold">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function AboutSections({ settings, showPlaceholders }: { settings: SiteSettings; showPlaceholders: boolean }) {
  const { about } = settings;
  const portrait = about.portraitUrl ? (
    <div className="relative aspect-[4/5] w-full max-w-xs overflow-hidden rounded-[var(--radius-card)] bg-surface-muted">
      <Image
        src={about.portraitUrl}
        alt={about.portraitAlt ?? `Portrait of ${settings.agentDisplayName}`}
        fill
        sizes="20rem"
        className="object-cover"
      />
    </div>
  ) : showPlaceholders ? (
    <div className="flex aspect-[4/5] w-full max-w-xs items-center justify-center rounded-[var(--radius-card)] border border-dashed border-border bg-surface-muted p-4 text-center">
      <ToConfirm label="professional portrait" />
    </div>
  ) : null;

  return (
    <Container className="py-12">
      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-gold-700">About Punya</p>
          <h1 className="mt-2 text-4xl font-semibold sm:text-5xl">{settings.agentDisplayName}</h1>
          <p className="mt-3 text-xl">
            {settings.agentTitle} · {settings.brokerageName}
          </p>
        </div>
        {portrait}
      </div>

      <div className="mt-10 flex max-w-3xl flex-col gap-10">
        <Section title="Introduction">
          {about.introduction ? (
            <p className="text-lg">{about.introduction}</p>
          ) : (
            showPlaceholders && <ToConfirm label="introduction" />
          )}
        </Section>

        <Section title="Service areas">
          <p>
            {settings.agentDisplayName} helps buyers looking for homes across Middle Tennessee, including:
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            {settings.markets.map((m) => (
              <li key={m.slug}>
                <Link href={`/homes-for-sale/${m.slug}`} className="underline underline-offset-2">
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Buyer representation">
          <ul className="list-disc space-y-2 pl-5">
            {REPRESENTATION.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Section>

        <Section title="Homebuying help">
          <ul className="list-disc space-y-2 pl-5">
            {HOMEBUYING_HELP.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-4">
            <Link href="/buy" className="underline underline-offset-2">
              Read the Buy a Home guide
            </Link>
          </p>
        </Section>

        <Section title="Contact">
          <ul className="flex flex-col gap-2">
            {settings.agentPhone && (
              <li>
                <a href={telHref(settings.agentPhone)} className="underline underline-offset-2">
                  {settings.agentPhone}
                </a>
              </li>
            )}
            {settings.agentEmail && (
              <li>
                <a href={`mailto:${settings.agentEmail}`} className="underline underline-offset-2">
                  {settings.agentEmail}
                </a>
              </li>
            )}
            <li>
              <Link href="/contact" className="underline underline-offset-2">
                Send Punya a message
              </Link>
            </li>
            <li>
              <Link href="/contact?type=consultation" className="underline underline-offset-2">
                Request a buyer consultation
              </Link>
            </li>
          </ul>
        </Section>
      </div>
    </Container>
  );
}
