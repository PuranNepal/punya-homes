"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { NoteFormState } from "@/components/admin/NoteForm";
import { ShowingStatus } from "@/generated/prisma/client";
import { requireAdmin } from "@/server/admin/session";
import { addShowingNote, setShowingStatus } from "@/server/admin/showings";
import { getDb } from "@/server/db/client";

const idSchema = z.string().min(1).max(64);
const statusSchema = z.enum(ShowingStatus);

function text(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

function refresh(showingId: string) {
  revalidatePath(`/admin/showings/${showingId}`);
  revalidatePath("/admin/showings");
}

export async function setShowingStatusAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const showingId = idSchema.safeParse(text(formData, "showingId"));
  const status = statusSchema.safeParse(text(formData, "status"));
  if (!showingId.success || !status.success) return;
  await setShowingStatus(getDb(), admin.email, showingId.data, status.data, new Date());
  refresh(showingId.data);
}

export async function addShowingNoteAction(_prev: NoteFormState, formData: FormData): Promise<NoteFormState> {
  const admin = await requireAdmin();
  const showingId = idSchema.safeParse(text(formData, "showingId"));
  if (!showingId.success) return { status: "error", error: "That showing request no longer exists." };
  const result = await addShowingNote(getDb(), admin.email, showingId.data, text(formData, "body"), new Date());
  if (!result.ok) return { status: "error", error: result.error };
  refresh(showingId.data);
  return { status: "saved" };
}
