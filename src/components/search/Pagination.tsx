import Link from "next/link";
import { cn } from "@/lib/cn";

type Props = { page: number; totalPages: number; hrefForPage: (page: number) => string };

const linkClass =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-sm font-semibold text-navy-900 hover:bg-surface-muted";

/** Previous/Next plus up to 5 numbered pages centred on the current one. */
export function Pagination({ page, totalPages, hrefForPage }: Props) {
  if (totalPages <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, totalPages - 4));
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, i) => start + i);

  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-1">
      {page > 1 && (
        <Link href={hrefForPage(page - 1)} className={linkClass} scroll>
          ← Previous
        </Link>
      )}
      {pages.map((n) => (
        <Link
          key={n}
          href={hrefForPage(n)}
          aria-current={n === page ? "page" : undefined}
          className={cn(linkClass, n === page && "bg-navy-900 text-white hover:bg-navy-900")}
        >
          {n}
        </Link>
      ))}
      {page < totalPages && (
        <Link href={hrefForPage(page + 1)} className={linkClass}>
          Next →
        </Link>
      )}
    </nav>
  );
}
