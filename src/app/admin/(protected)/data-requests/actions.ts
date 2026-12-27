"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/server/admin/session";
import { completeDeletionRequest } from "@/server/admin/data-requests";
import { getDb } from "@/server/db/client";

const idSchema = z.string().min(1).max(64);

export async function completeDeletionRequestAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const raw = formData.get("requestId");
  const requestId = idSchema.safeParse(typeof raw === "string" ? raw : "");
  if (!requestId.success) return;
  await completeDeletionRequest(getDb(), admin.email, requestId.data, new Date());
  revalidatePath("/admin/data-requests");
  revalidatePath("/admin");
}
