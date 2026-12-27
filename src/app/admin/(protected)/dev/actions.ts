"use server";

import { revalidatePath } from "next/cache";
import { runAlerts } from "@/server/alerts/run-alerts";
import { requireAdmin } from "@/server/admin/session";
import { getEnv, isDevServer } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getListingService } from "@/server/listings/listing-service";
import { seedDemoListings } from "@/server/listings/mock/seed-demo";
import { runOutboxNow } from "@/server/leads/outbox";

export type DevToolState = { message: string };

const NOT_AVAILABLE: DevToolState = { message: "Not available." };

export async function runAlertsAction(): Promise<DevToolState> {
  if (!isDevServer(getEnv())) return NOT_AVAILABLE;
  await requireAdmin();
  const alerts = await runAlerts({ db: getDb(), search: (c) => getListingService().search(c), now: new Date() });
  await runOutboxNow();
  revalidatePath("/admin/dev");
  return { message: `Checked ${alerts.checked} saved searches, queued ${alerts.queued} alerts.` };
}

export async function processOutboxAction(): Promise<DevToolState> {
  if (!isDevServer(getEnv())) return NOT_AVAILABLE;
  await requireAdmin();
  const r = await runOutboxNow();
  return { message: `Sent ${r.done}, retrying ${r.retried}, failed ${r.failed}.` };
}

export async function reseedDemoAction(): Promise<DevToolState> {
  if (!isDevServer(getEnv())) return NOT_AVAILABLE;
  await requireAdmin();
  const n = await seedDemoListings(getDb());
  return { message: `Seeded ${n} demo listings.` };
}
