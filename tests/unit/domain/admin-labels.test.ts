import { expect, test } from "vitest";
import { INQUIRY_TYPE_LABEL, LEAD_STATUS_LABEL, SHOWING_STATUS_LABEL } from "@/domain/admin-labels";

test("labels match the owner's status names exactly", () => {
  expect(Object.values(LEAD_STATUS_LABEL)).toEqual(["New", "Contacted", "Qualified", "Showing Requested", "Actively Searching", "Under Contract", "Closed", "Inactive"]);
  expect(Object.values(SHOWING_STATUS_LABEL)).toEqual(["Requested", "Contacted", "Scheduled", "Completed", "Cancelled", "Declined"]);
});

test("inquiry type labels cover every type", () => {
  expect(Object.values(INQUIRY_TYPE_LABEL)).toEqual(["Contact", "Property info", "Question", "Showing request", "Consultation", "Saved homes", "Alert request"]);
});
