/** Equal Housing Opportunity notice. Text comes from settings (requires broker/legal review). */
export function EqualHousingStatement({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2 text-sm">
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 11 12 4l9 7" />
        <path d="M5 10v10h14V10" />
        <path d="M9 13h6M9 16h6" />
      </svg>
      <span>{text}</span>
    </p>
  );
}
