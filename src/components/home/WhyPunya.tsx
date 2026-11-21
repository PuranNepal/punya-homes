import { ToConfirm } from "@/components/compliance/ToConfirm";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import type { SiteSettings } from "@/config/site-defaults";

// Service descriptions only — no achievements, statistics, or testimonials.
const POINTS = [
  { title: "Personalized buyer assistance", text: "Help focused on your priorities, budget, and timeline as a buyer." },
  { title: "Local market knowledge", text: "Guidance on neighborhoods and communities across Middle Tennessee." },
  { title: "Property search support", text: "Help finding and narrowing down homes that fit what you are looking for." },
  { title: "Showing coordination", text: "Scheduling and coordinating visits to the homes you want to see." },
  {
    title: "Guidance through the buying process",
    text: "Support from your first search through offer, inspection, and closing.",
  },
] as const;

export function WhyPunya({ settings, showPlaceholders }: { settings: SiteSettings; showPlaceholders: boolean }) {
  return (
    <section aria-labelledby="why-punya" className="py-16">
      <Container className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div id="why-punya">
          <SectionHeading eyebrow={`${settings.agentDisplayName}, ${settings.agentTitle}`} title="Why work with Punya?" />
          <div className="mt-4 text-lg">
            {settings.home.whyPunyaIntro ? (
              <p>{settings.home.whyPunyaIntro}</p>
            ) : (
              showPlaceholders && <ToConfirm label="introduction" />
            )}
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {POINTS.map((p) => (
            <li key={p.title} className="rounded-[var(--radius-card)] border border-border p-5">
              <span aria-hidden="true" className="mb-3 block h-1 w-10 rounded-full bg-gold-500" />
              <h3 className="text-lg font-semibold">{p.title}</h3>
              <p className="mt-1 text-sm">{p.text}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
