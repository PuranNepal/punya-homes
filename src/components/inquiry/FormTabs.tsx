"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import type { InquiryKind } from "@/domain/inquiry";
import type { SiteSettings } from "@/server/settings/site-settings";
import { InquiryForm, type InquiryListing } from "./InquiryForm";

export type FormTab = { id: string; label: string; kind: InquiryKind };

type Props = {
  tabs: FormTab[];
  active: string;
  /** Search param that selects the tab, so it works without JavaScript. */
  param: string;
  /** Fragment appended to tab links, without the "#". */
  anchor?: string;
  listing?: InquiryListing;
  token: string;
  settings: Pick<SiteSettings, "agentLicensedName" | "brokerageName">;
};

export function FormTabs({ tabs, active, param, anchor, listing, token, settings }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [selected, setSelected] = useState(active);
  const [seenActive, setSeenActive] = useState(active);
  // A server navigation (e.g. a panel button) changes the active prop; follow it.
  if (seenActive !== active) {
    setSeenActive(active);
    setSelected(active);
  }

  // Each token is single-use. Forms remount on every tab switch, so they must start from the
  // latest unspent token: a success token from the last submission, or a new one from the server.
  // A token prop seen before (e.g. restored by back/forward) may already be spent, so it is ignored.
  const [latestToken, setLatestToken] = useState(token);
  const [propTokens, setPropTokens] = useState<string[]>([token]);
  if (!propTokens.includes(token)) {
    setPropTokens([...propTokens, token]);
    setLatestToken(token);
  }

  const current = tabs.find((t) => t.id === selected) ?? tabs[0];
  const hrefFor = (id: string) => `${pathname}?${param}=${id}${anchor ? `#${anchor}` : ""}`;

  const select = (id: string, focus = false) => {
    setSelected(id);
    router.replace(hrefFor(id), { scroll: false });
    if (focus) document.getElementById(`tab-${param}-${id}`)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const i = tabs.findIndex((t) => t.id === current.id);
    let next = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    select(tabs[next].id, true);
  };

  return (
    <div>
      <div role="tablist" aria-label="Contact options" className="flex flex-wrap gap-2" onKeyDown={onKeyDown}>
        {tabs.map((t) => {
          const isActive = t.id === current.id;
          return (
            <Link
              key={t.id}
              id={`tab-${param}-${t.id}`}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${param}`}
              tabIndex={isActive ? 0 : -1}
              href={hrefFor(t.id)}
              scroll={false}
              replace
              onClick={(e) => {
                e.preventDefault();
                select(t.id);
              }}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold",
                isActive
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-border bg-white text-navy-900 hover:bg-surface-muted",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`panel-${param}`}
        aria-labelledby={`tab-${param}-${current.id}`}
        className="mt-5"
      >
        <InquiryForm
          key={current.kind}
          kind={current.kind}
          listing={listing}
          initialToken={latestToken}
          onToken={setLatestToken}
          settings={settings}
        />
      </div>
    </div>
  );
}
