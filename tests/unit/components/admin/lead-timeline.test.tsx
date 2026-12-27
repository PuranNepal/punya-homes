import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LeadTimeline } from "@/components/admin/LeadTimeline";

const items = [
  { id: "a", kind: "note", summary: "Newest note", actor: "admin@example.test", createdAt: new Date("2026-12-27T18:00:00Z") },
  { id: "b", kind: "inquiry", summary: "Contact inquiry received", actor: null, createdAt: new Date("2026-12-26T18:00:00Z") },
];

describe("LeadTimeline", () => {
  it("lists summaries newest first, each with its actor or Website", () => {
    render(<LeadTimeline activities={items} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Newest note")).toBeTruthy();
    expect(within(rows[0]).getByText(/admin@example\.test/)).toBeTruthy();
    expect(within(rows[1]).getByText("Contact inquiry received")).toBeTruthy();
    expect(within(rows[1]).getByText(/Website/)).toBeTruthy();
  });

  it("says so when there is no activity", () => {
    render(<LeadTimeline activities={[]} />);
    expect(screen.getByText("No activity yet.")).toBeTruthy();
  });
});
