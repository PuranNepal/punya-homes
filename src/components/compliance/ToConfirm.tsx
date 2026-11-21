/** Development-only marker for business details not yet supplied. Never rendered publicly. */
export function ToConfirm({ label }: { label: string }) {
  return (
    <span className="rounded border border-dashed border-amber-500 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-900">
      [TO CONFIRM: {label}]
    </span>
  );
}
