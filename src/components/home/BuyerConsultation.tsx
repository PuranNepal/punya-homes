import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import type { SiteSettings } from "@/config/site-defaults";

export function BuyerConsultation({ settings }: { settings: SiteSettings }) {
  return (
    <section aria-labelledby="buyer-consultation" className="py-8">
      <Container>
        <div className="rounded-3xl bg-navy-900 px-6 py-12 text-center text-white sm:px-12">
          <h2 id="buyer-consultation" className="text-3xl font-semibold text-white sm:text-4xl">
            Ready to start your home search?
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-white/85">{settings.home.consultationText}</p>
          <div className="mt-8">
            <Button href="/contact?type=consultation" variant="gold" size="lg">
              Schedule a Buyer Consultation
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
