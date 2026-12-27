// Pure module (no `server-only`): imported by UI, scripts and tests.
import type { InquiryType, LeadStatus, ShowingStatus } from "@/generated/prisma/client";

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  SHOWING_REQUESTED: "Showing Requested",
  ACTIVELY_SEARCHING: "Actively Searching",
  UNDER_CONTRACT: "Under Contract",
  CLOSED: "Closed",
  INACTIVE: "Inactive",
};

export const SHOWING_STATUS_LABEL: Record<ShowingStatus, string> = {
  REQUESTED: "Requested",
  CONTACTED: "Contacted",
  SCHEDULED: "Scheduled",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  DECLINED: "Declined",
};

export const INQUIRY_TYPE_LABEL: Record<InquiryType, string> = {
  CONTACT: "Contact",
  PROPERTY_INFO: "Property info",
  QUESTION: "Question",
  SHOWING_REQUEST: "Showing request",
  CONSULTATION: "Consultation",
  SAVED_HOMES: "Saved homes",
  ALERT_REQUEST: "Alert request",
};
