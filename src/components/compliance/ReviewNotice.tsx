/** Marks draft copy that still needs review. Shown in every mode until the copy is approved. */
export function ReviewNotice({ children }: { children: string }) {
  return (
    <p role="note" className="rounded-lg border border-amber-500 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
      {children}
    </p>
  );
}
