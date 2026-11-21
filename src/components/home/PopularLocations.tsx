import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { featuredMarkets, type Market } from "@/config/markets";

export function PopularLocations({ markets }: { markets: Market[] }) {
  return (
    <section aria-labelledby="popular-locations" className="py-16">
      <Container>
        <div id="popular-locations">
          <SectionHeading
            eyebrow="Explore"
            title="Popular locations"
            subtitle="Start your search in some of Middle Tennessee's most sought-after communities."
          />
        </div>
        <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          {featuredMarkets(markets).map((m, i) => (
            <li key={m.slug}>
              <Link
                href={`/search?city=${m.slug}`}
                className="group relative flex h-32 flex-col justify-end overflow-hidden rounded-[var(--radius-card)] p-4 text-white shadow-[var(--shadow-card)] sm:h-40"
                style={{ background: `linear-gradient(160deg, #1d2f55 0%, #0f1b33 ${55 + (i % 4) * 10}%)` }}
              >
                <span
                  aria-hidden="true"
                  className="absolute right-3 top-3 h-10 w-10 rounded-full border border-gold-500/60 transition-transform group-hover:scale-110"
                />
                <span className="font-heading text-xl font-semibold text-white">{m.name}</span>
                <span className="text-sm text-white/80">{m.county} County</span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
