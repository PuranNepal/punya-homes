const COLORS = ["bg-navy-900", "bg-gold-500", "bg-navy-700", "bg-gold-700", "bg-charcoal/50"];

/** A simple proportional bar of the monthly parts. Decorative: the list beside it carries the numbers. */
export function BreakdownBar({ parts }: { parts: { label: string; amount: number }[] }) {
  const shown = parts.filter((p) => p.amount > 0);
  const sum = shown.reduce((s, p) => s + p.amount, 0);
  if (sum <= 0) return null;
  return (
    <div aria-hidden="true" className="flex h-3 w-full overflow-hidden rounded-full bg-surface-muted">
      {shown.map((p, i) => (
        <span key={p.label} className={COLORS[i % COLORS.length]} style={{ width: `${(p.amount / sum) * 100}%` }} />
      ))}
    </div>
  );
}
