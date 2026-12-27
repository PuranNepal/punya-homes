import Link from "next/link";
import { todayInChicago } from "@/domain/inquiry";
import { requireAdmin } from "@/server/admin/session";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  await requireAdmin();
  const db = getDb();
  const today = todayInChicago(new Date());
  const [newLeads, showings, dataRequests, followUps] = await Promise.all([
    db.lead.count({ where: { status: "NEW" } }),
    db.showingRequest.count({ where: { status: "REQUESTED" } }),
    db.dataDeletionRequest.count({ where: { completedAt: null } }),
    db.followUpTask.count({ where: { completedAt: null, dueDate: { not: null, lte: today } } }),
  ]);
  const tiles = [
    { label: "New leads", count: newLeads, href: "/admin/leads?status=NEW" },
    { label: "Showing requests to contact", count: showings, href: "/admin/showings?status=REQUESTED" },
    { label: "Open data requests", count: dataRequests, href: "/admin/data-requests" },
    { label: "Follow-ups due", count: followUps, href: "/admin/leads?followUp=due" },
  ];
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Overview</h1>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={t.href} className="block rounded-lg border border-border bg-white p-4 hover:bg-surface-muted">
              <span className="block text-3xl font-semibold text-navy-900">{t.count}</span>
              <span className="text-sm text-charcoal">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
