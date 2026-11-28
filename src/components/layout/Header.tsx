import Link from "next/link";
import { BrokerageIdentification } from "@/components/compliance/BrokerageIdentification";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";
import { SavedCount } from "@/components/saved/SavedCount";
import { MobileMenu } from "./MobileMenu";
import { NAV_ITEMS } from "./nav";

export function Header({ settings, showPlaceholders }: { settings: SiteSettings; showPlaceholders: boolean }) {
  return (
    <header className="relative z-30 border-b border-border bg-white">
      <div className="bg-navy-900 py-1.5 text-white">
        <Container>
          <BrokerageIdentification settings={settings} showPlaceholders={showPlaceholders} variant="bar" />
        </Container>
      </div>
      <Container className="flex h-16 items-center justify-between gap-4">
        <Link href="/" className="whitespace-nowrap font-heading text-lg font-bold tracking-[0.12em] text-navy-900 sm:text-xl sm:tracking-[0.2em]">
          {settings.brandName}
        </Link>
        <nav aria-label="Primary" className="hidden xl:block">
          <ul className="flex items-center gap-1 lg:gap-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="whitespace-nowrap rounded-full px-3 py-2 text-sm font-medium text-charcoal hover:bg-surface-muted hover:text-navy-900"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <SavedCount />
          <span className="hidden sm:block">
            <Button href="/search" variant="gold">
              Find Your Home
            </Button>
          </span>
          <MobileMenu />
        </div>
      </Container>
    </header>
  );
}
