import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";
import { requireAdmin } from "@/server/admin/session";
import { listDeletionRequests, type DeletionRequestRow } from "@/server/admin/data-requests";
import { getDb } from "@/server/db/client";
import { completeDeletionRequestAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Data requests", robots: { index: false, follow: false } };

const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" });

function Table({ rows, open }: { rows: DeletionRequestRow[]; open: boolean }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-charcoal">
            <th className="py-2 pr-4 font-medium">Requested</th>
            <th className="py-2 pr-4 font-medium">Person</th>
            <th className="py-2 pr-4 font-medium">Source</th>
            <th className="py-2 font-medium">{open ? "Action" : "Completed"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-border align-top">
              <td className="py-2 pr-4 whitespace-nowrap">{stamp.format(r.requestedAt)}</td>
              <td className="py-2 pr-4">{r.contact ?? "Deleted"}</td>
              <td className="py-2 pr-4">{r.source}</td>
              <td className="py-2">
                {open ? (
                  <form action={completeDeletionRequestAction}>
                    <input type="hidden" name="requestId" value={r.id} />
                    <p className="mb-2 max-w-sm text-charcoal">
                      This permanently removes this person&apos;s contact details, messages, notes and saved searches. It
                      can&apos;t be undone.
                    </p>
                    <Button type="submit">Complete</Button>
                  </form>
                ) : (
                  r.completedAt && stamp.format(r.completedAt)
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function AdminDataRequestsPage() {
  await requireAdmin();
  const { open, completed } = await listDeletionRequests(getDb());
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Data requests</h1>
      <section className="mt-6">
        <h2 className="font-serif text-xl text-navy-900">Open</h2>
        {open.length === 0 ? <p className="mt-2 text-charcoal">No open requests.</p> : <Table rows={open} open />}
      </section>
      <section className="mt-8">
        <h2 className="font-serif text-xl text-navy-900">Completed</h2>
        {completed.length === 0 ? <p className="mt-2 text-charcoal">None yet.</p> : <Table rows={completed} open={false} />}
      </section>
    </>
  );
}
