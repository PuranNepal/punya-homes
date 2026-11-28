import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  CONTACT_NOTICE_VERSION,
  MARKETING_CONSENT_VERSION,
  type InquiryKind,
  type ValidatedInquiry,
} from "@/domain/inquiry";

export type ListingSnapshot = {
  mlsId: string | null;
  line1: string | null;
  city: string;
  postalCode: string;
  price: number | null;
};

export type InquiryRecordInput = ValidatedInquiry & {
  submissionToken: string;
  ipHash: string | null;
  /** `found: null` means the lookup failed, so whether the listing exists is unknown. */
  listing: { providerKey: string; listingId: string; found: boolean | null; snapshot: ListingSnapshot | null } | null;
  /** kind "saved_homes": each saved home, looked up on the server. */
  savedListings?: SavedListingEntry[];
};

export type SavedListingEntry = { listingId: string; found: boolean | null; snapshot: ListingSnapshot | null };

export type InquiryRecordResult = { inquiryId: string; leadId: string; duplicate: boolean };

const TYPE_BY_KIND = {
  contact: "CONTACT",
  property_info: "PROPERTY_INFO",
  question: "QUESTION",
  showing: "SHOWING_REQUEST",
  consultation: "CONSULTATION",
  saved_homes: "SAVED_HOMES",
} as const satisfies Record<InquiryKind, string>;

function activitySummary(input: InquiryRecordInput): { kind: string; summary: string } {
  const ref = input.listing?.snapshot?.mlsId ?? input.listing?.listingId ?? input.listingId;
  switch (input.kind) {
    case "showing":
      return {
        kind: "showing_request",
        summary: `Showing request: ${ref} on ${input.showing?.preferredDate} (${input.showing?.preferredTime})`,
      };
    case "question":
      return { kind: "question", summary: ref ? `Question about ${ref}` : "Question received" };
    case "property_info":
      return { kind: "property_info", summary: `Property info request: ${ref}` };
    case "consultation":
      return { kind: "consultation", summary: "Consultation request" };
    case "saved_homes": {
      const n = input.savedListings?.length ?? input.savedListingIds?.length ?? 0;
      return { kind: "saved_homes", summary: `Saved homes sent: ${n} ${n === 1 ? "home" : "homes"}` };
    }
    default:
      return { kind: "message", summary: "Message received" };
  }
}

type LeadContact = Pick<ValidatedInquiry, "name" | "email" | "emailNormalized" | "phone" | "phoneNormalized">;

/**
 * Finds the visitor's lead or creates one, inside the caller's transaction.
 * Dedupe by normalized email, then by phone (spec §5.8). With an email given, the phone fallback
 * only matches a lead that has no email yet (it then gains this one, which is free because the
 * email lookup found no owner). A phone lead with a different email is another person: merging
 * would send this visitor's confirmation to that other address. Gaps are filled; nothing is overwritten.
 */
export async function findOrCreateLead(tx: Prisma.TransactionClient, input: LeadContact) {
  let lead = input.emailNormalized
    ? await tx.lead.findUnique({ where: { emailNormalized: input.emailNormalized } })
    : null;
  if (!lead && input.phoneNormalized) {
    lead = await tx.lead.findFirst({
      where: { phoneNormalized: input.phoneNormalized, ...(input.emailNormalized ? { emailNormalized: null } : {}) },
      orderBy: { createdAt: "asc" },
    });
  }

  if (!lead) {
    return tx.lead.create({
      data: {
        name: input.name,
        email: input.email,
        emailNormalized: input.emailNormalized,
        phone: input.phone,
        phoneNormalized: input.phoneNormalized,
        source: "website",
      },
    });
  }
  const fill: Prisma.LeadUpdateInput = {};
  if (!lead.name) fill.name = input.name;
  if (!lead.phoneNormalized && input.phoneNormalized) {
    fill.phone = input.phone;
    fill.phoneNormalized = input.phoneNormalized;
  }
  if (!lead.emailNormalized && input.emailNormalized) {
    fill.email = input.email;
    fill.emailNormalized = input.emailNormalized;
  }
  return Object.keys(fill).length > 0 ? tx.lead.update({ where: { id: lead.id }, data: fill }) : lead;
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function attempt(db: PrismaClient, input: InquiryRecordInput): Promise<InquiryRecordResult> {
  return db.$transaction(async (tx) => {
    const existing = await tx.inquiry.findUnique({ where: { submissionToken: input.submissionToken } });
    if (existing) return { inquiryId: existing.id, leadId: existing.leadId, duplicate: true };

    const lead = await findOrCreateLead(tx, input);

    const type = TYPE_BY_KIND[input.kind];
    const inquiry = await tx.inquiry.create({
      data: {
        leadId: lead.id,
        type,
        message: input.message,
        listingProviderKey: input.listing?.providerKey ?? null,
        listingId: input.listing?.listingId ?? input.listingId,
        listingFound: input.listing?.found ?? null,
        listingSnapshot: input.listing?.snapshot ?? Prisma.JsonNull,
        preferences: input.preferences ?? Prisma.JsonNull,
        savedListings: input.savedListings ?? Prisma.JsonNull,
        submissionToken: input.submissionToken,
        ...(type === "SHOWING_REQUEST" && input.showing
          ? { showing: { create: { preferredDate: input.showing.preferredDate, preferredTime: input.showing.preferredTime } } }
          : {}),
      },
    });

    if (lead.status === "NEW" && type === "SHOWING_REQUEST") {
      await tx.lead.update({ where: { id: lead.id }, data: { status: "SHOWING_REQUESTED" } });
    }

    await tx.activity.create({ data: { leadId: lead.id, ...activitySummary(input) } });

    await tx.consentRecord.createMany({
      data: [
        { leadId: lead.id, kind: "contact_request", granted: true, textVersion: CONTACT_NOTICE_VERSION, ipHash: input.ipHash },
        {
          leadId: lead.id,
          kind: "marketing_email",
          granted: input.marketingConsent,
          textVersion: MARKETING_CONSENT_VERSION,
          ipHash: input.ipHash,
        },
      ],
    });

    const payload = { inquiryId: inquiry.id };
    const types = ["crm.sync_inquiry", "email.agent_notification"];
    if (input.email) types.push("email.visitor_confirmation");
    await tx.outboxEvent.createMany({ data: types.map((t) => ({ type: t, payload })) });

    return { inquiryId: inquiry.id, leadId: lead.id, duplicate: false };
  });
}

/**
 * Records an inquiry, its lead, consents and outbox events in one transaction.
 * A unique-constraint race (same submission token, or the same new email arriving
 * twice at once) aborts that transaction, so it is retried once: the retry then
 * sees the winner's rows and reports a duplicate or reuses the lead.
 */
export async function recordInquiry(db: PrismaClient, input: InquiryRecordInput): Promise<InquiryRecordResult> {
  try {
    return await attempt(db, input);
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    return attempt(db, input);
  }
}
