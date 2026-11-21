import Link from "next/link";
import { BrokerageIdentification } from "@/components/compliance/BrokerageIdentification";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";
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
        <Link href="/" className="font-heading text-xl font-bold tracking-[0.2em] text-navy-900">
          {settings.brandName}
        </Link>
        <nav aria-label="Primary" className="hidden md:block">
          <ul className="flex items-center gap-1 lg:gap-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="rounded-full px-3 py-2 text-sm font-medium text-charcoal hover:bg-surface-muted hover:text-navy-900"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          <Button href="/search" variant="gold" className="hidden sm:inline-flex">
            Find Your Home
          </Button>
          <MobileMenu />
        </div>
      </Container>
    </header>
  );
}
