import type { CSSProperties } from "react";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";
import { QuickSearchForm } from "./QuickSearchForm";

/** Rooftop silhouette used until a licensed hero photo is supplied (settings.heroImageUrl). */
function Rooftops() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 200"
      preserveAspectRatio="none"
      className="absolute inset-x-0 bottom-0 h-40 w-full text-white/[0.06]"
    >
      <path
        fill="currentColor"
        d="M0 200V130l60-40 60 40v-30h40v-40l70-50 70 50v70l50-35 50 35V90h30V60l60-45 60 45v55l50-30 50 30v-40h40v-30l80-55 80 55v80l40-25 40 25V95l60-40 60 40v35l50-30 50 30V200z"
      />
    </svg>
  );
}

export function Hero({ settings }: { settings: SiteSettings }) {
  const background: CSSProperties = settings.heroImageUrl
    ? {
        backgroundImage: `linear-gradient(rgb(15 27 51 / 0.7), rgb(15 27 51 / 0.7)), url(${settings.heroImageUrl})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : { background: "radial-gradient(ellipse at 20% 0%, #2a4170 0%, #1d2f55 40%, #0f1b33 100%)" };

  return (
    <section className="relative overflow-hidden pb-16 pt-16 sm:pt-24" style={background}>
      {!settings.heroImageUrl && <Rooftops />}
      <Container className="relative">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-gold-500">{settings.tagline}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold text-white sm:text-6xl">
          {settings.home.heroHeadline}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-white/90 sm:text-xl">{settings.home.heroSubtext}</p>
        <div className="mt-10">
          <QuickSearchForm />
        </div>
        <div className="mt-6">
          <Button href="/contact" variant="outlineLight" size="lg">
            Contact Punya
          </Button>
        </div>
      </Container>
    </section>
  );
}
