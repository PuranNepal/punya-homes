const count = new Intl.NumberFormat("en-US");

export function ResultsHeader({ total, page, totalPages }: { total: number; page: number; totalPages: number }) {
  return (
    <p aria-live="polite" className="text-sm text-charcoal/80">
      <span className="text-base font-semibold text-navy-900">
        {count.format(total)} {total === 1 ? "home" : "homes"}
      </span>
      {totalPages > 1 && <span className="ml-2">· Page {page} of {totalPages}</span>}
    </p>
  );
}
