import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { LeadTimeline } from "@/components/admin/LeadTimeline";
import { NoteForm } from "@/components/admin/NoteForm";
import { TaskList } from "@/components/admin/TaskList";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { INQUIRY_TYPE_LABEL, LEAD_STATUS_LABEL, SHOWING_STATUS_LABEL } from "@/domain/admin-labels";
import { isValidRecordId } from "@/domain/admin-ids";
import { LeadStatus } from "@/generated/prisma/client";
import { ANONYMIZED_LEAD_ERROR } from "@/server/admin/lead-changes";
import { requireAdmin } from "@/server/admin/session";
import { getLeadDetail } from "@/server/admin/leads";
import { getDb } from "@/server/db/client";
import { addNoteAction, setStatusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lead", robots: { index: false, follow: false } };

const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" });
const STATUS_OPTIONS = Object.values(LeadStatus).map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }));
const FREQUENCY_LABEL = { INSTANT: "Instant", DAILY: "Daily", WEEKLY: "Weekly" } as const;

const snapshotSchema = z.object({ line1: z.string().optional(), city: z.string().optional() });
const savedListingsSchema = z.array(
  z.object({ listingId: z.string(), found: z.boolean().optional(), snapshot: snapshotSchema.nullish() }),
);

function address(snapshot: unknown): string | null {
  const parsed = snapshotSchema.safeParse(snapshot);
  if (!parsed.success) return null;
  const parts = [parsed.data.line1, parsed.data.city].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(", ") : null;
}

function preferenceLines(preferences: unknown): string[] {
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) return [];
  return Object.entries(preferences)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
}

function ListingLink({ listingId, snapshot }: { listingId: string; snapshot: unknown }) {
  const addr = address(snapshot);
  return (
    <Link href={`/homes/${encodeURIComponent(listingId)}/listing`} className="font-medium text-navy-900 underline underline-offset-4">
      {addr ?? listingId}
    </Link>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-serif text-xl text-navy-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default async function AdminLeadDetailPage({ params }: PageProps<"/admin/leads/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!isValidRecordId(id)) notFound();
  const lead = await getLeadDetail(getDb(), id);
  if (!lead) notFound();
  const notes = lead.activities.filter((a) => a.kind === "note");

  return (
    <>
      <p className="text-sm">
        <Link href="/admin/leads" className="text-navy-900 underline underline-offset-4">
          All leads
        </Link>
      </p>
      <h1 className="mt-2 font-serif text-3xl text-navy-900">{lead.name}</h1>
      <p className="mt-1 text-sm text-charcoal">Created {stamp.format(lead.createdAt)}</p>

      <Section title="Contact">
        <dl className="grid gap-1 text-charcoal sm:grid-cols-[8rem_1fr]">
          <dt className="font-medium">Email</dt>
          <dd>
            {lead.email ? (
              <a href={`mailto:${lead.email}`} className="text-navy-900 underline underline-offset-4">
                {lead.email}
              </a>
            ) : (
              "None"
            )}
          </dd>
          <dt className="font-medium">Phone</dt>
          <dd>
            {lead.phone ? (
              <a href={`tel:${lead.phone}`} className="text-navy-900 underline underline-offset-4">
                {lead.phone}
              </a>
            ) : (
              "None"
            )}
          </dd>
          <dt className="font-medium">Status</dt>
          <dd>{LEAD_STATUS_LABEL[lead.status]}</dd>
        </dl>
        <form action={setStatusAction} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="leadId" value={lead.id} />
          <Select label="Change status" name="status" options={STATUS_OPTIONS} defaultValue={lead.status} />
          <Button type="submit">Save status</Button>
        </form>
      </Section>

      <Section title="Inquiries">
        {lead.inquiries.length === 0 ? (
          <p className="text-charcoal">No inquiries.</p>
        ) : (
          <ul className="space-y-4">
            {lead.inquiries.map((i) => {
              const prefs = preferenceLines(i.preferences);
              return (
                <li key={i.id} className="rounded-lg border border-border p-3">
                  <p className="font-medium text-navy-900">
                    {INQUIRY_TYPE_LABEL[i.type]} <span className="font-normal text-charcoal">· {stamp.format(i.createdAt)}</span>
                  </p>
                  {i.listingId && (
                    <p className="mt-1 text-sm text-charcoal">
                      Listing: <ListingLink listingId={i.listingId} snapshot={i.listingSnapshot} />
                    </p>
                  )}
                  {i.message && <p className="mt-1 whitespace-pre-wrap break-words text-charcoal">{i.message}</p>}
                  {prefs.length > 0 && (
                    <ul className="mt-1 text-sm text-charcoal">
                      {prefs.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  )}
                  {i.showing && (
                    <p className="mt-1 text-sm text-charcoal">
                      Showing: {SHOWING_STATUS_LABEL[i.showing.status]}, preferred {i.showing.preferredDate},{" "}
                      {i.showing.preferredTime}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title="Saved homes sent">
        {(() => {
          const sent = lead.inquiries.flatMap((i) => {
            const parsed = savedListingsSchema.safeParse(i.savedListings);
            return parsed.success ? parsed.data : [];
          });
          if (sent.length === 0) return <p className="text-charcoal">None.</p>;
          return (
            <ul className="space-y-1 text-charcoal">
              {sent.map((s, idx) => (
                <li key={`${s.listingId}-${idx}`}>
                  <ListingLink listingId={s.listingId} snapshot={s.snapshot} />
                </li>
              ))}
            </ul>
          );
        })()}
      </Section>

      <Section title="Saved searches">
        {lead.savedSearches.length === 0 ? (
          <p className="text-charcoal">None.</p>
        ) : (
          <ul className="space-y-1 text-charcoal">
            {lead.savedSearches.map((s, idx) => (
              <li key={`${s.name}-${idx}`}>
                {s.name} · {FREQUENCY_LABEL[s.frequency]} · {s.confirmed ? "Confirmed" : "Not confirmed"}
                {s.paused ? " · Paused" : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Consent records">
        {lead.consents.length === 0 ? (
          <p className="text-charcoal">None.</p>
        ) : (
          <ul className="space-y-1 text-charcoal">
            {lead.consents.map((c) => (
              <li key={c.id}>
                {c.kind}: {c.granted ? "granted" : "declined"} · version {c.textVersion} · {stamp.format(c.createdAt)}
                {c.withdrawnAt ? ` · withdrawn ${stamp.format(c.withdrawnAt)}` : ""}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Notes">
        {lead.deleted ? (
          <p className="text-charcoal">{ANONYMIZED_LEAD_ERROR}</p>
        ) : (
          <NoteForm action={addNoteAction} targetName="leadId" targetId={lead.id} />
        )}
        {notes.length > 0 && (
          <ul className="mt-4 space-y-3">
            {notes.map((n) => (
              <li key={n.id} className="rounded-lg bg-surface-muted p-3">
                <p className="whitespace-pre-wrap break-words text-charcoal">{n.summary}</p>
                <p className="mt-1 text-xs text-gray-600">
                  {n.actor ?? "Website"} · {stamp.format(n.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Follow-up tasks">
        {lead.deleted ? (
          <p className="text-charcoal">{ANONYMIZED_LEAD_ERROR}</p>
        ) : (
          <TaskList leadId={lead.id} tasks={lead.tasks} />
        )}
      </Section>

      <Section title="Timeline">
        <LeadTimeline activities={lead.activities} />
      </Section>
    </>
  );
}
