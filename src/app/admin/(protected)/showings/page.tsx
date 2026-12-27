import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { SHOWING_STATUS_LABEL } from "@/domain/admin-labels";
import { formatPreferredDate } from "@/domain/showing-format";
import { requireAdmin } from "@/server/admin/session";
import { listShowings, parseShowingFilters, type ShowingFilters } from "@/server/admin/showings";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Showing requests", robots: { index: false, follow: false } };

function pageHref(f: ShowingFilters, page: number): string {
  const qs = new URLSearchParams();
  if (f.status) qs.set("status", f.status);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `/admin/showings?${s}` : "/admin/showings";
}

export default async function AdminShowingsPage({ searchParams }: PageProps<"/admin/showings">) {
  await requireAdmin();
  const filters = parseShowingFilters(await searchParams);
  const { rows, total, page, pageCount } = await listShowings(getDb(), filters);
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Showing requests</h1>
      <form method="get" action="/admin/showings" className="mt-6 flex flex-wrap items-end gap-3">
        <Select
          label="Status"
          name="status"
          defaultValue={filters.status ?? ""}
          options={[
            { value: "", label: "Any" },
            ...Object.entries(SHOWING_STATUS_LABEL).map(([value, label]) => ({ value, label })),
          ]}
        />
        <Button type="submit">Apply filter</Button>
        <Button href="/admin/showings" variant="ghost">
          Clear
        </Button>
      </form>
      <p className="mt-6 text-sm text-charcoal">
        {total} {total === 1 ? "showing request" : "showing requests"}
      </p>
      {rows.length === 0 ? (
        <p className="mt-4 text-charcoal">No showing requests match this filter.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-charcoal">
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Time</th>
                <th className="py-2 pr-4 font-medium">Lead</th>
                <th className="py-2 pr-4 font-medium">Home</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border align-top">
                  <td className="py-2 pr-4 whitespace-nowrap">
                    <Link href={`/admin/showings/${r.id}`} className="font-medium text-navy-900 underline underline-offset-4">
                      {formatPreferredDate(r.preferredDate)}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{r.preferredTime}</td>
                  <td className="py-2 pr-4">
                    <Link href={`/admin/leads/${r.leadId}`} className="text-navy-900 underline underline-offset-4">
                      {r.leadName}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">
                    {r.listingId ? (
                      <Link
                        href={`/homes/${encodeURIComponent(r.listingId)}/listing`}
                        className="text-navy-900 underline underline-offset-4"
                      >
                        {r.address ?? r.listingId}
                      </Link>
                    ) : (
                      "None"
                    )}
                  </td>
                  <td className="py-2">{SHOWING_STATUS_LABEL[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav aria-label="Pagination" className="mt-6 flex items-center gap-4 text-sm">
        {page > 1 && (
          <Link href={pageHref(filters, page - 1)} className="font-medium text-navy-900 underline underline-offset-4">
            Previous
          </Link>
        )}
        <span className="text-charcoal">
          Page {page} of {pageCount}
        </span>
        {page < pageCount && (
          <Link href={pageHref(filters, page + 1)} className="font-medium text-navy-900 underline underline-offset-4">
            Next
          </Link>
        )}
      </nav>
    </>
  );
}
