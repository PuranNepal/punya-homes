"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSavedListings, type SavedLookup } from "@/app/saved/actions";
import { ListingCard } from "@/components/listings/ListingCard";
import type { SiteSettings } from "@/config/site-defaults";
import { useSavedHomes } from "@/lib/saved-homes-store";

/** Settings for the "Send these to Punya" form (filled in by the page). */
export type SendFormConfig = { initialToken: string; settings: SiteSettings };

export function SavedHomesView({ sendForm }: { sendForm: SendFormConfig | null }) {
  const { saved, remove } = useSavedHomes();
  const [lookups, setLookups] = useState<SavedLookup[] | null>(null);
  const key = JSON.stringify(saved);

  useEffect(() => {
    let cancelled = false;
    const refs = JSON.parse(key) as typeof saved;
    if (refs.length === 0) {
      Promise.resolve().then(() => !cancelled && setLookups([]));
    } else {
      getSavedListings(refs)
        .then((result) => !cancelled && setLookups(result))
        .catch(() => !cancelled && setLookups(refs.map((ref) => ({ ref, listing: null }))));
    }
    return () => {
      cancelled = true;
    };
  }, [key]);

  void sendForm; // the "Send these to Punya" form is added with the saved_homes inquiry kind

  return (
    <div>
      <p className="mt-2 text-sm text-charcoal/80">Saved homes are kept on this device only.</p>
      {lookups === null ? (
        <p role="status" className="mt-8">
          Loading your saved homes…
        </p>
      ) : saved.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-card)] border border-dashed border-border bg-surface-muted px-6 py-16 text-center">
          <p className="font-heading text-2xl text-navy-900">You haven&apos;t saved any homes yet.</p>
          <Link
            href="/search"
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-700"
          >
            Search homes
          </Link>
        </div>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {lookups
            .filter((l) => saved.some((s) => s.listingId === l.ref.listingId && s.providerKey === l.ref.providerKey))
            .map(({ ref, listing }) => (
              <li key={`${ref.providerKey}:${ref.listingId}`}>
                {listing ? (
                  <ListingCard listing={listing} />
                ) : (
                  <div className="flex h-full flex-col items-start justify-between gap-4 rounded-[var(--radius-card)] border border-border bg-surface-muted p-5">
                    <p className="font-medium">This home is no longer available.</p>
                    <button
                      type="button"
                      onClick={() => remove(ref)}
                      className="min-h-11 rounded-full border border-navy-900 px-5 text-sm font-semibold text-navy-900 hover:bg-white"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
