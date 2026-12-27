const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" });

export type TimelineActivity = { id: string; kind: string; summary: string; actor: string | null; createdAt: Date };

export function LeadTimeline({ activities }: { activities: TimelineActivity[] }) {
  if (activities.length === 0) return <p className="text-charcoal">No activity yet.</p>;
  const sorted = [...activities].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return (
    <ol className="space-y-3">
      {sorted.map((a) => (
        <li key={a.id} className="border-l-2 border-border pl-3">
          <p className="whitespace-pre-wrap break-words text-charcoal">{a.summary}</p>
          <p className="text-xs text-gray-600">
            {a.actor ?? "Website"} · <time dateTime={a.createdAt.toISOString()}>{stamp.format(a.createdAt)}</time>
          </p>
        </li>
      ))}
    </ol>
  );
}
