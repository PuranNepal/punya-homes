"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { countSearchResults } from "@/app/search/actions";
import type { FilterOptions, SearchCriteria } from "@/domain/search";
import { toQueryString, type ParsedSearch } from "@/domain/search-params";
import { FilterControls } from "./FilterControls";
import { activeFilterCount, applyPatch, searchHref } from "./filter-model";

type Props = { parsed: ParsedSearch; options: FilterOptions; locationSuggestions: string[]; total: number };

const count = new Intl.NumberFormat("en-US");

/** Mobile filters: a full-screen dialog where changes are staged and applied with "Show N homes". */
export function FilterSheet({ parsed, options, locationSuggestions, total }: Props) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SearchCriteria>(parsed.criteria);
  const [matches, setMatches] = useState<number | null>(total);
  const request = useRef(0);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const active = activeFilterCount(parsed.criteria);

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  function openSheet() {
    setDraft(parsed.criteria);
    setMatches(total);
    setOpen(true);
  }

  async function update(next: SearchCriteria) {
    setDraft(next);
    setMatches(null);
    const id = ++request.current; // only the newest count is shown
    const n = await countSearchResults(toQueryString({ ...parsed, criteria: next }));
    if (id === request.current) setMatches(n);
  }

  function apply() {
    router.replace(searchHref({ ...parsed, criteria: draft }), { scroll: false });
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("button, input, select")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (e.key === "Tab" && dialog) {
        const focusable = dialog.querySelectorAll<HTMLElement>("button, input, select, summary, a[href]");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={toggleRef}
        type="button"
        onClick={openSheet}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-navy-900 px-5 text-sm font-semibold text-navy-900"
      >
        {active > 0 ? `Filters (${active} active)` : "Filters"}
      </button>
      {open && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-50 flex flex-col bg-white"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 id={titleId} className="font-sans text-lg font-semibold">
              Filters
            </h2>
            <button type="button" onClick={close} className="min-h-11 min-w-11 text-2xl" aria-label="Close filters">
              ×
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-5">
            <FilterControls
              value={draft}
              onChange={(patch) => void update(applyPatch(draft, patch))}
              options={options}
              locationSuggestions={locationSuggestions}
            />
          </div>
          <div className="flex items-center gap-3 border-t border-border px-4 py-3">
            <button type="button" onClick={() => void update({})} className="min-h-11 px-3 text-sm font-semibold underline">
              Clear all
            </button>
            <button
              type="button"
              onClick={apply}
              className="min-h-12 flex-1 rounded-full bg-navy-900 px-5 font-semibold text-white"
            >
              {matches === null ? "Show homes" : `Show ${count.format(matches)} ${matches === 1 ? "home" : "homes"}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
