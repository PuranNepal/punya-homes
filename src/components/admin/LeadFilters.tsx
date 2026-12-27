import { MARKETS } from "@/config/markets";
import { INQUIRY_TYPE_LABEL, LEAD_STATUS_LABEL } from "@/domain/admin-labels";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type { LeadFilters as Filters } from "@/server/admin/leads";

const ANY = { value: "", label: "Any" };

/** A GET form, so the filters live in the URL. */
export function LeadFilters({ filters }: { filters: Filters }) {
  return (
    <form method="get" action="/admin/leads" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Input label="Search name, email or phone" name="q" defaultValue={filters.q ?? ""} maxLength={100} />
      <Select
        label="Status"
        name="status"
        defaultValue={filters.status ?? ""}
        options={[ANY, ...Object.entries(LEAD_STATUS_LABEL).map(([value, label]) => ({ value, label }))]}
      />
      <Select
        label="Inquiry type"
        name="type"
        defaultValue={filters.type ?? ""}
        options={[ANY, ...Object.entries(INQUIRY_TYPE_LABEL).map(([value, label]) => ({ value, label }))]}
      />
      <Select
        label="City"
        name="city"
        defaultValue={filters.city ?? ""}
        options={[ANY, ...MARKETS.map((m) => ({ value: m.slug, label: m.name }))]}
      />
      <Input label="From" name="from" type="date" defaultValue={filters.from ?? ""} />
      <Input label="To" name="to" type="date" defaultValue={filters.to ?? ""} />
      <Select
        label="Showing request"
        name="showing"
        defaultValue={filters.showing ?? ""}
        options={[ANY, { value: "yes", label: "Has a showing request" }, { value: "no", label: "No showing request" }]}
      />
      <Select
        label="Follow-ups"
        name="followUp"
        defaultValue={filters.followUp ?? ""}
        options={[ANY, { value: "due", label: "Due today or overdue" }]}
      />
      <div className="flex items-end gap-3">
        <Button type="submit">Apply filters</Button>
        <Button href="/admin/leads" variant="ghost">
          Clear
        </Button>
      </div>
    </form>
  );
}
