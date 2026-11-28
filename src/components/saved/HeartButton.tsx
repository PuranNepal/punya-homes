"use client";

import { useSavedHomes, type SavedRef } from "@/lib/saved-homes-store";
import { cn } from "@/lib/cn";

type Props = { listingRef: SavedRef; address: string | null; className?: string };

/** Save / unsave a home on this device. Sits outside card links so it never navigates. */
export function HeartButton({ listingRef, address, className }: Props) {
  const { isSaved, toggle } = useSavedHomes();
  const saved = isSaved(listingRef);
  const where = address ?? "this home";

  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${where} from saved homes` : `Save ${where} to saved homes`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(listingRef);
      }}
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-white/95 text-navy-900 shadow-md hover:bg-white",
        className,
      )}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" strokeWidth="2" stroke="currentColor" fill={saved ? "currentColor" : "none"}>
        <path
          strokeLinejoin="round"
          d="M12 20.5s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.5-7.5 10.1-7.5 10.1Z"
        />
      </svg>
    </button>
  );
}
