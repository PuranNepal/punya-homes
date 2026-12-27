import type { Metadata } from "next";
import Link from "next/link";
import { LeadFilters } from "@/components/admin/LeadFilters";
import { INQUIRY_TYPE_LABEL, LEAD_STATUS_LABEL } from "@/domain/admin-labels";
import { requireAdmin } from "@/server/admin/session";
import { listLeads, parseLeadFilters, type LeadFilters as Filters } from "@/server/admin/leads";
import { getDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leads", robots: { index: false, follow: false } };

const dateFmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", dateStyle: "medium" });

function pageHref(f: Filters, page: number): string {
  const qs = new URLSearchParams();
  for (const key of ["q", "status", "type", "city", "from", "to", "showing", "followUp"] as const) {
    const v = f[key];
    if (v) qs.set(key, v);
  }
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return s ? `/admin/leads?${s}` : "/admin/leads";
}

export default async function AdminLeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  await requireAdmin();
  const filters = parseLeadFilters(await searchParams);
  const { rows, total, page, pageCount } = await listLeads(getDb(), filters);
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Leads</h1>
      <div className="mt-6">
        <LeadFilters filters={filters} />
      </div>
      <p className="mt-6 text-sm text-charcoal">
        {total} {total === 1 ? "lead" : "leads"}
      </p>
      {rows.length === 0 ? (
        <p className="mt-4 text-charcoal">No leads match these filters.</p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-charcoal">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Contact</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 pr-4 font-medium">Latest inquiry</th>
                <th className="py-2 pr-4 font-medium">City</th>
                <th className="py-2 font-medium">Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-border align-top">
                  <td className="py-2 pr-4">
                    <Link href={`/admin/leads/${r.id}`} className="font-medium text-navy-900 underline underline-offset-4">
                      {r.name}
                    </Link>
                  </td>
                  <td className="py-2 pr-4 text-charcoal">
                    {r.email && <span className="block">{r.email}</span>}
                    {r.phone && <span className="block">{r.phone}</span>}
                  </td>
                  <td className="py-2 pr-4">{LEAD_STATUS_LABEL[r.status]}</td>
                  <td className="py-2 pr-4">
                    {r.latestType ? INQUIRY_TYPE_LABEL[r.latestType] : "None"}
                    {r.inquiryCount > 1 && <span className="text-charcoal"> ({r.inquiryCount})</span>}
                    {r.hasShowing && <span className="block text-charcoal">Showing requested</span>}
                  </td>
                  <td className="py-2 pr-4">{r.city ?? ""}</td>
                  <td className="py-2 whitespace-nowrap">{dateFmt.format(r.createdAt)}</td>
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
