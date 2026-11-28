"use client";

import Link from "next/link";
import { useSavedHomes } from "@/lib/saved-homes-store";

/** Header link to /saved with a count of homes saved on this device. */
export function SavedCount() {
  const { saved } = useSavedHomes();
  const count = saved.length;
  return (
    <Link
      href="/saved"
      aria-label={count > 0 ? `Saved homes (${count})` : "Saved homes"}
      className="relative inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-2 text-sm font-medium text-navy-900 hover:bg-surface-muted"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" strokeWidth="2" stroke="currentColor" fill="none">
        <path
          strokeLinejoin="round"
          d="M12 20.5s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.5-7.5 10.1-7.5 10.1Z"
        />
      </svg>
      <span className="hidden whitespace-nowrap lg:inline">Saved homes</span>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-gold-500 px-1 text-center text-xs font-bold text-navy-900 lg:static"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
