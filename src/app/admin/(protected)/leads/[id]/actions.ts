"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LeadStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/admin/session";
import { addFollowUpTask, addLeadNote, completeFollowUpTask, setLeadStatus } from "@/server/admin/lead-changes";
import { getDb } from "@/server/db/client";

export type LeadFormState = { status: "idle" } | { status: "saved" } | { status: "error"; error: string };

const idSchema = z.string().min(1).max(64);
const statusSchema = z.enum(LeadStatus);

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

function refresh(leadId: string) {
  revalidatePath(`/admin/leads/${leadId}`);
}

export async function setStatusAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const leadId = idSchema.safeParse(text(formData, "leadId"));
  const status = statusSchema.safeParse(text(formData, "status"));
  if (!leadId.success || !status.success) return;
  await setLeadStatus(getDb(), admin.email, leadId.data, status.data, new Date());
  refresh(leadId.data);
}

export async function addNoteAction(_prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const admin = await requireAdmin();
  const leadId = idSchema.safeParse(text(formData, "leadId"));
  if (!leadId.success) return { status: "error", error: "That lead no longer exists." };
  const result = await addLeadNote(getDb(), admin.email, leadId.data, text(formData, "body"), new Date());
  if (!result.ok) return { status: "error", error: result.error };
  refresh(leadId.data);
  return { status: "saved" };
}

export async function addTaskAction(_prev: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const admin = await requireAdmin();
  const leadId = idSchema.safeParse(text(formData, "leadId"));
  if (!leadId.success) return { status: "error", error: "That lead no longer exists." };
  const result = await addFollowUpTask(
    getDb(),
    admin.email,
    leadId.data,
    { title: text(formData, "title"), dueDate: text(formData, "dueDate") },
    new Date(),
  );
  if (!result.ok) return { status: "error", error: result.error };
  refresh(leadId.data);
  return { status: "saved" };
}

export async function completeTaskAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const taskId = idSchema.safeParse(text(formData, "taskId"));
  const leadId = idSchema.safeParse(text(formData, "leadId"));
  if (!taskId.success || !leadId.success) return;
  await completeFollowUpTask(getDb(), admin.email, taskId.data, new Date());
  refresh(leadId.data);
}
