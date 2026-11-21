import Link from "next/link";

export function EmptyResults({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-border bg-surface-muted px-6 py-16 text-center">
      <p className="font-heading text-2xl text-navy-900">No homes match your search.</p>
      <p className="mt-2">Try widening your price range, choosing fewer filters, or searching a nearby area.</p>
      {hasFilters && (
        <Link
          href="/search"
          className="mt-6 inline-flex min-h-11 items-center rounded-full bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-700"
        >
          Clear all filters
        </Link>
      )}
    </div>
  );
}
