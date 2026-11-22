import { Button } from "@/components/ui/Button";
import { telHref } from "@/lib/phone";
import type { SiteSettings } from "@/server/settings/site-settings";

type Props = { settings: Pick<SiteSettings, "agentPhone"> };

export function MobileContactBar({ settings }: Props) {
  return (
    <div
      data-mobile-contact-bar=""
      aria-label="Contact Punya"
      role="region"
      className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-border bg-white p-3 lg:hidden"
    >
      <Button href="?inquiry=showing#contact-punya" className="flex-1">
        Schedule a Showing
      </Button>
      <Button href="?inquiry=message#contact-punya" variant="secondary" className="flex-1">
        Message
      </Button>
      {settings.agentPhone && (
        <Button href={telHref(settings.agentPhone)} variant="secondary">
          Call
        </Button>
      )}
    </div>
  );
}
