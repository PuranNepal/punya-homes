import Link from "next/link";
import { BrokerageIdentification } from "@/components/compliance/BrokerageIdentification";
import { EqualHousingStatement } from "@/components/compliance/EqualHousingStatement";
import { ToConfirm } from "@/components/compliance/ToConfirm";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";
import { telHref } from "@/lib/phone";

const LEGAL_LINKS = [
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Use", href: "/terms" },
  { label: "Fair Housing", href: "/fair-housing" },
  { label: "Accessibility", href: "/accessibility" },
] as const;

type Props = { settings: SiteSettings; showPlaceholders: boolean; showIdxDisclaimer: boolean };

export function Footer({ settings, showPlaceholders, showIdxDisclaimer }: Props) {
  const agentPhone = settings.agentPhone?.trim() || null;
  const agentEmail = settings.agentEmail?.trim() || null;
  return (
    <footer className="mt-16 bg-navy-900 text-white">
      <Container className="grid gap-10 py-12 md:grid-cols-3">
        <div className="space-y-3">
          <p className="font-heading text-xl font-bold tracking-[0.2em]">{settings.brandName}</p>
          <p className="text-sm text-white/85">{settings.tagline}</p>
          <BrokerageIdentification settings={settings} showPlaceholders={showPlaceholders} variant="footer" />
        </div>
        <div className="space-y-2 text-sm">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-gold-500">Contact</h2>
          <p>{settings.agentDisplayName}</p>
          {agentPhone ? (
            <p>
              <a href={telHref(agentPhone)} className="hover:underline">{agentPhone}</a>
            </p>
          ) : (
            showPlaceholders && <p><ToConfirm label="agent phone" /></p>
          )}
          {agentEmail ? (
            <p>
              <a href={`mailto:${agentEmail}`} className="hover:underline">{agentEmail}</a>
            </p>
          ) : (
            showPlaceholders && <p><ToConfirm label="agent email" /></p>
          )}
          <p>
            <Link href="/contact" className="underline underline-offset-2">Send Punya a message</Link>
          </p>
        </div>
        <div className="space-y-3 text-sm">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-gold-500">Information</h2>
          <ul className="space-y-2">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="hover:underline">{l.label}</Link>
              </li>
            ))}
          </ul>
          <EqualHousingStatement text={settings.fairHousingStatement} />
        </div>
      </Container>
      <Container className="border-t border-white/15 py-6">
        <nav aria-label="Service areas">
          <h2 className="font-sans text-sm font-semibold uppercase tracking-widest text-gold-500">Service areas</h2>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {settings.markets.map((m) => (
              <li key={m.slug}>
                <Link href={`/homes-for-sale/${m.slug}`} className="text-white/85 hover:text-white hover:underline">
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
      {showIdxDisclaimer && settings.idxDisclaimerText && (
        <Container className="border-t border-white/15 py-6">
          <p className="text-xs text-white/80">{settings.idxDisclaimerText}</p>
        </Container>
      )}
    </footer>
  );
}
