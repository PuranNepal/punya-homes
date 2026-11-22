import { Button } from "@/components/ui/Button";
import { telHref } from "@/lib/phone";
import type { SiteSettings } from "@/server/settings/site-settings";

type Props = { settings: Pick<SiteSettings, "agentDisplayName" | "agentPhone"> };

export function ContactPanel({ settings }: Props) {
  return (
    <div className="hidden rounded-xl border border-border bg-white p-6 shadow-sm lg:block">
      <h2 className="text-xl font-semibold">Interested in This Home?</h2>
      <p className="mt-2 text-charcoal/80">
        Contact {settings.agentDisplayName} for more information or to request a private showing.
      </p>
      <div className="mt-5 flex flex-col gap-3">
        <Button href="?inquiry=showing#contact-punya">Schedule a Showing</Button>
        <Button href="?inquiry=question#contact-punya" variant="secondary">
          Ask a Question
        </Button>
        {settings.agentPhone && (
          <Button href={telHref(settings.agentPhone)} variant="secondary">
            Call Punya
          </Button>
        )}
        <Button href="?inquiry=message#contact-punya" variant="ghost">
          Send a Message
        </Button>
      </div>
    </div>
  );
}
