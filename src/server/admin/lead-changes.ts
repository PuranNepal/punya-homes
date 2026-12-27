// Pure module (no `server-only`): imported by server actions and integration tests.
// Every function that changes state does so in one transaction with its Activity/AuditLog rows.
import type { LeadStatus, Prisma, PrismaClient } from "@/generated/prisma/client";
import { LEAD_STATUS_LABEL } from "@/domain/admin-labels";
import { parseYmd } from "./leads";

export type ChangeResult = { ok: true } | { ok: false; error: string };

export const ANONYMIZED_LEAD_ERROR = "This person's information was deleted. Notes and tasks can't be added.";

/** A lead whose data was deleted on request: completeDeletionRequest leaves an Activity of kind "deleted". */
export async function isAnonymizedLead(db: PrismaClient | Prisma.TransactionClient, leadId: string): Promise<boolean> {
  return (await db.activity.count({ where: { leadId, kind: "deleted" } })) > 0;
}

export const NOTE_MAX = 2000;
export const TASK_TITLE_MAX = 200;

/** Shared by lead notes and showing notes: trimmed text, or the message to show the admin. */
export function validateNoteBody(body: string): { ok: true; text: string } | { ok: false; error: string } {
  const text = body.trim();
  if (text.length === 0) return { ok: false, error: "Please write a note." };
  if (text.length > NOTE_MAX) return { ok: false, error: "Notes can be up to 2000 characters." };
  return { ok: true, text };
}

export async function setLeadStatus(
  db: PrismaClient,
  actor: string,
  leadId: string,
  status: LeadStatus,
  now: Date,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { status: true } });
    if (!lead || lead.status === status) return false;
    // Guarded on the old status so two racing saves cannot both log a change.
    const updated = await tx.lead.updateMany({ where: { id: leadId, status: lead.status }, data: { status } });
    if (updated.count === 0) return false;
    await tx.activity.create({
      data: {
        leadId,
        kind: "status_change",
        summary: `Status changed from ${LEAD_STATUS_LABEL[lead.status]} to ${LEAD_STATUS_LABEL[status]}`,
        actor,
        createdAt: now,
      },
    });
    await tx.auditLog.create({
      data: {
        actor,
        action: "lead.status_changed",
        targetType: "Lead",
        targetId: leadId,
        detail: { from: lead.status, to: status },
        createdAt: now,
      },
    });
    return true;
  });
}

export async function addLeadNote(
  db: PrismaClient,
  actor: string,
  leadId: string,
  body: string,
  now: Date,
): Promise<ChangeResult> {
  const checked = validateNoteBody(body);
  if (!checked.ok) return checked;
  const text = checked.text;
  return db.$transaction(async (tx) => {
    if (!(await tx.lead.findUnique({ where: { id: leadId }, select: { id: true } }))) {
      return { ok: false, error: "That lead no longer exists." } as const;
    }
    if (await isAnonymizedLead(tx, leadId)) return { ok: false, error: ANONYMIZED_LEAD_ERROR } as const;
    await tx.activity.create({ data: { leadId, kind: "note", summary: text, actor, createdAt: now } });
    return { ok: true } as const;
  });
}

export async function addFollowUpTask(
  db: PrismaClient,
  actor: string,
  leadId: string,
  input: { title: string; dueDate?: string },
  now: Date,
): Promise<ChangeResult> {
  const title = input.title.trim();
  if (title.length === 0) return { ok: false, error: "Please enter a task." };
  if (title.length > TASK_TITLE_MAX) return { ok: false, error: "Task titles can be up to 200 characters." };
  const dueDate = (input.dueDate ?? "").trim();
  if (dueDate !== "" && parseYmd(dueDate) === null) return { ok: false, error: "Please enter a valid due date." };
  return db.$transaction(async (tx) => {
    if (!(await tx.lead.findUnique({ where: { id: leadId }, select: { id: true } }))) {
      return { ok: false, error: "That lead no longer exists." } as const;
    }
    if (await isAnonymizedLead(tx, leadId)) return { ok: false, error: ANONYMIZED_LEAD_ERROR } as const;
    await tx.followUpTask.create({
      data: { leadId, title, dueDate: dueDate === "" ? null : dueDate, createdBy: actor, createdAt: now },
    });
    await tx.activity.create({
      data: {
        leadId,
        kind: "task_added",
        summary: dueDate === "" ? `Follow-up added: ${title}` : `Follow-up added: ${title} (due ${dueDate})`,
        actor,
        createdAt: now,
      },
    });
    return { ok: true } as const;
  });
}

/** Idempotent: only the first call completes the task and logs an activity. */
export async function completeFollowUpTask(db: PrismaClient, actor: string, taskId: string, now: Date): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const task = await tx.followUpTask.findUnique({ where: { id: taskId }, select: { leadId: true, title: true } });
    if (!task) return false;
    const updated = await tx.followUpTask.updateMany({ where: { id: taskId, completedAt: null }, data: { completedAt: now } });
    if (updated.count === 0) return false;
    await tx.activity.create({
      data: { leadId: task.leadId, kind: "task_done", summary: `Follow-up done: ${task.title}`, actor, createdAt: now },
    });
    return true;
  });
}
