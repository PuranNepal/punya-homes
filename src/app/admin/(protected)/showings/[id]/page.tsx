import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteForm } from "@/components/admin/NoteForm";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { isValidRecordId } from "@/domain/admin-ids";
import { SHOWING_STATUS_LABEL } from "@/domain/admin-labels";
import { formatPreferredDate } from "@/domain/showing-format";
import { ShowingStatus } from "@/generated/prisma/client";
import { ANONYMIZED_LEAD_ERROR } from "@/server/admin/lead-changes";
import { requireAdmin } from "@/server/admin/session";
import { getShowingDetail } from "@/server/admin/showings";
import { getDb } from "@/server/db/client";
import { addShowingNoteAction, setShowingStatusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Showing request", robots: { index: false, follow: false } };

const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" });
const STATUS_OPTIONS = Object.values(ShowingStatus).map((s) => ({ value: s, label: SHOWING_STATUS_LABEL[s] }));

export default async function AdminShowingDetailPage({ params }: PageProps<"/admin/showings/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!isValidRecordId(id)) notFound();
  const showing = await getShowingDetail(getDb(), id);
  if (!showing) notFound();

  return (
    <>
      <p className="text-sm">
        <Link href="/admin/showings" className="text-navy-900 underline underline-offset-4">
          All showing requests
        </Link>
      </p>
      <h1 className="mt-2 font-serif text-3xl text-navy-900">Showing request</h1>
      <p className="mt-2 rounded-lg bg-surface-muted p-3 text-sm text-charcoal">
        A showing request is not a confirmed appointment until you confirm it with the buyer.
      </p>

      <dl className="mt-6 grid gap-1 text-charcoal sm:grid-cols-[8rem_1fr]">
        <dt className="font-medium">Lead</dt>
        <dd>
          <Link href={`/admin/leads/${showing.leadId}`} className="text-navy-900 underline underline-offset-4">
            {showing.leadName}
          </Link>
        </dd>
        <dt className="font-medium">Home</dt>
        <dd>
          {showing.listingId ? (
            <Link
              href={`/homes/${encodeURIComponent(showing.listingId)}/listing`}
              className="text-navy-900 underline underline-offset-4"
            >
              {showing.address ?? showing.listingId}
            </Link>
          ) : (
            "None"
          )}
        </dd>
        <dt className="font-medium">Preferred date</dt>
        <dd>{formatPreferredDate(showing.preferredDate)}</dd>
        <dt className="font-medium">Preferred time</dt>
        <dd>{showing.preferredTime}</dd>
        <dt className="font-medium">Status</dt>
        <dd>{SHOWING_STATUS_LABEL[showing.status]}</dd>
        <dt className="font-medium">Message</dt>
        <dd className="whitespace-pre-wrap break-words">{showing.message ?? "None"}</dd>
      </dl>

      <form action={setShowingStatusAction} className="mt-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="showingId" value={showing.id} />
        <Select label="Change status" name="status" options={STATUS_OPTIONS} defaultValue={showing.status} />
        <Button type="submit">Save status</Button>
      </form>

      <section className="mt-8">
        <h2 className="font-serif text-xl text-navy-900">Notes</h2>
        <div className="mt-3">
          {showing.leadDeleted ? (
            <p className="text-charcoal">{ANONYMIZED_LEAD_ERROR}</p>
          ) : (
            <NoteForm action={addShowingNoteAction} targetName="showingId" targetId={showing.id} />
          )}
          {showing.notes.length > 0 && (
            <ul className="mt-4 space-y-3">
              {showing.notes.map((n) => (
                <li key={n.id} className="rounded-lg bg-surface-muted p-3">
                  <p className="whitespace-pre-wrap break-words text-charcoal">{n.summary}</p>
                  <p className="mt-1 text-xs text-gray-600">
                    {n.actor ?? "Website"} · {stamp.format(n.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
