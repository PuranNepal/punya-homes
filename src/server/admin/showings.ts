// Pure module (no `server-only`): imported by the admin pages, actions and integration tests.
import { z } from "zod";
import { ShowingStatus, type Prisma, type PrismaClient } from "@/generated/prisma/client";
import { SHOWING_STATUS_LABEL } from "@/domain/admin-labels";
import { ANONYMIZED_LEAD_ERROR, type ChangeResult, isAnonymizedLead, validateNoteBody } from "./lead-changes";

export const SHOWING_PAGE_SIZE = 25;

export type ShowingFilters = { status?: ShowingStatus; page: number };

export type ShowingRow = {
  id: string;
  preferredDate: string;
  preferredTime: string;
  status: ShowingStatus;
  leadId: string;
  leadName: string;
  listingId: string | null;
  address: string | null;
};

export type ShowingDetail = ShowingRow & {
  message: string | null;
  /** True once the person's information was deleted on request. */
  leadDeleted: boolean;
  notes: { id: string; summary: string; actor: string | null; createdAt: Date }[];
};

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseShowingFilters(params: Params): ShowingFilters {
  const pageRaw = first(params.page);
  const page = pageRaw !== undefined && /^\d{1,9}$/.test(pageRaw) && Number(pageRaw) >= 1 ? Number(pageRaw) : 1;
  const status = z.enum(ShowingStatus).safeParse(first(params.status));
  return { status: status.success ? status.data : undefined, page };
}

function snapshotAddress(snapshot: Prisma.JsonValue | null): string | null {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const parts = [snapshot.line1, snapshot.city].filter((p): p is string => typeof p === "string" && p !== "");
  return parts.length > 0 ? parts.join(", ") : null;
}

const rowInclude = {
  inquiry: { select: { listingId: true, listingSnapshot: true, message: true, lead: { select: { id: true, name: true } } } },
} satisfies Prisma.ShowingRequestInclude;

type RowSource = Prisma.ShowingRequestGetPayload<{ include: typeof rowInclude }>;

function toRow(s: RowSource): ShowingRow {
  return {
    id: s.id,
    preferredDate: s.preferredDate,
    preferredTime: s.preferredTime,
    status: s.status,
    leadId: s.inquiry.lead.id,
    leadName: s.inquiry.lead.name,
    listingId: s.inquiry.listingId,
    address: snapshotAddress(s.inquiry.listingSnapshot),
  };
}

export async function listShowings(
  db: PrismaClient,
  f: ShowingFilters,
): Promise<{ rows: ShowingRow[]; total: number; page: number; pageCount: number }> {
  const where: Prisma.ShowingRequestWhereInput = f.status ? { status: f.status } : {};
  const total = await db.showingRequest.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / SHOWING_PAGE_SIZE));
  const page = Math.min(Math.max(1, f.page), pageCount);
  const found = await db.showingRequest.findMany({
    where,
    orderBy: [{ preferredDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    skip: (page - 1) * SHOWING_PAGE_SIZE,
    take: SHOWING_PAGE_SIZE,
    include: rowInclude,
  });
  return { rows: found.map(toRow), total, page, pageCount };
}

export async function getShowingDetail(db: PrismaClient, id: string): Promise<ShowingDetail | null> {
  const s = await db.showingRequest.findUnique({
    where: { id },
    include: {
      ...rowInclude,
      activities: { where: { kind: "showing_note" }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] },
    },
  });
  if (!s) return null;
  return {
    ...toRow(s),
    message: s.inquiry.message,
    leadDeleted: await isAnonymizedLead(db, s.inquiry.lead.id),
    notes: s.activities.map((a) => ({ id: a.id, summary: a.summary, actor: a.actor, createdAt: a.createdAt })),
  };
}

export async function setShowingStatus(
  db: PrismaClient,
  actor: string,
  id: string,
  status: ShowingStatus,
  now: Date,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const showing = await tx.showingRequest.findUnique({
      where: { id },
      select: { status: true, inquiry: { select: { leadId: true } } },
    });
    if (!showing || showing.status === status) return false;
    // Guarded on the old status so two racing saves cannot both log a change.
    const updated = await tx.showingRequest.updateMany({ where: { id, status: showing.status }, data: { status } });
    if (updated.count === 0) return false;
    await tx.activity.create({
      data: {
        leadId: showing.inquiry.leadId,
        showingRequestId: id,
        kind: "showing_status",
        summary: `Showing status changed from ${SHOWING_STATUS_LABEL[showing.status]} to ${SHOWING_STATUS_LABEL[status]}`,
        actor,
        createdAt: now,
      },
    });
    await tx.auditLog.create({
      data: {
        actor,
        action: "showing.status_changed",
        targetType: "ShowingRequest",
        targetId: id,
        detail: { from: showing.status, to: status },
        createdAt: now,
      },
    });
    return true;
  });
}

export async function addShowingNote(
  db: PrismaClient,
  actor: string,
  id: string,
  body: string,
  now: Date,
): Promise<ChangeResult> {
  const checked = validateNoteBody(body);
  if (!checked.ok) return checked;
  return db.$transaction(async (tx) => {
    const showing = await tx.showingRequest.findUnique({ where: { id }, select: { inquiry: { select: { leadId: true } } } });
    if (!showing) return { ok: false, error: "That showing request no longer exists." } as const;
    if (await isAnonymizedLead(tx, showing.inquiry.leadId)) return { ok: false, error: ANONYMIZED_LEAD_ERROR } as const;
    await tx.activity.create({
      data: {
        leadId: showing.inquiry.leadId,
        showingRequestId: id,
        kind: "showing_note",
        summary: checked.text,
        actor,
        createdAt: now,
      },
    });
    return { ok: true } as const;
  });
}
