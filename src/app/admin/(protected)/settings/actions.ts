"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/admin/session";
import { getDb } from "@/server/db/client";
import type { EditableSettings } from "@/server/settings/settings-schema";
import { saveSiteSettings } from "@/server/settings/settings-store";

type FieldErrors = Partial<Record<keyof EditableSettings, string>>;

export type SaveSettingsState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; errors: FieldErrors; values?: Partial<Record<keyof EditableSettings, string | string[]>> };

const TEXT_FIELDS = [
  "agentDisplayName",
  "agentLicensedName",
  "agentTitle",
  "brokerageName",
  "fairHousingStatement",
  "heroHeadline",
  "heroSubtext",
  "consultationText",
  "brokeragePhone",
  "agentPhone",
  "agentEmail",
  "idxDisclaimerText",
  "whyPunyaIntro",
  "aboutIntroduction",
  "portraitUrl",
  "portraitAlt",
] as const satisfies readonly (keyof EditableSettings)[];

export async function saveSettingsAction(_prev: SaveSettingsState, formData: FormData): Promise<SaveSettingsState> {
  const admin = await requireAdmin();
  const values: Record<string, string | string[]> = {};
  for (const name of TEXT_FIELDS) {
    const raw = formData.get(name);
    values[name] = typeof raw === "string" ? raw : "";
  }
  for (const name of ["serviceAreaSlugs", "featuredSlugs"] as const) {
    values[name] = formData.getAll(name).filter((v): v is string => typeof v === "string");
  }
  const result = await saveSiteSettings(getDb(), admin.email, values, new Date());
  if (!result.ok) return { status: "error", errors: result.errors, values };
  revalidatePath("/", "layout");
  return { status: "saved" };
}
