import type { SiteSettings } from "@/config/site-defaults";
import { cn } from "@/lib/cn";
import { telHref } from "@/lib/phone";
import { ToConfirm } from "./ToConfirm";

type Props = {
  settings: SiteSettings;
  showPlaceholders: boolean;
  variant: "bar" | "footer";
};

/** Agent + brokerage identification required in advertising. Shown in the header bar and footer. */
export function BrokerageIdentification({ settings, showPlaceholders, variant }: Props) {
  const phone = settings.brokeragePhone?.trim() ? settings.brokeragePhone.trim() : null;
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1",
        variant === "bar" ? "text-xs sm:text-sm" : "text-sm",
      )}
    >
      <span>
        {settings.agentDisplayName}, {settings.agentTitle}
      </span>
      <span aria-hidden="true">|</span>
      <span className="font-semibold">{settings.brokerageName}</span>
      {phone ? (
        <>
          <span aria-hidden="true">|</span>
          <a href={telHref(phone)} className="underline-offset-2 hover:underline">
            {phone}
          </a>
        </>
      ) : (
        showPlaceholders && (
          <>
            <span aria-hidden="true">|</span>
            <ToConfirm label="brokerage phone" />
          </>
        )
      )}
    </p>
  );
}
