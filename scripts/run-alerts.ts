// Checks saved searches once and sends due alerts: `pnpm alerts:run`.
// Imports only pure modules (tsx cannot load `server-only`).
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { runAlerts } from "../src/server/alerts/run-alerts";
import { parseEnv } from "../src/server/config/env";
import { LocalCrmProvider } from "../src/server/crm/local-crm";
import { pgAdapterConfig } from "../src/server/db/pool-config";
import { getEmailProvider } from "../src/server/email/email-provider";
import { processOutbox } from "../src/server/leads/process-outbox";
import { getScriptListingSearch } from "../src/server/listings/script-provider";
import { loadSiteSettings } from "../src/server/settings/settings-store";
import { getSigningSecret } from "../src/server/security/signing-secret";

config({ path: ".env.local" });
config();

async function main() {
  const env = parseEnv({ ...process.env, NODE_ENV: process.env.NODE_ENV ?? "development" });
  const db = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  try {
    const alerts = await runAlerts({ db, search: getScriptListingSearch(env, db), now: new Date() });
    console.log(`Alerts: ${alerts.checked} searches checked, ${alerts.queued} alerts queued.`);
    const outbox = await processOutbox({
      db,
      email: getEmailProvider(env),
      crm: new LocalCrmProvider(),
      settings: await loadSiteSettings(db),
      agentEmail: env.AGENT_NOTIFICATION_EMAIL ?? null,
      links: { secret: getSigningSecret(env), site: env },
    });
    console.log(`Outbox: ${outbox.done} done, ${outbox.retried} retried, ${outbox.failed} failed.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "alerts run failed");
  process.exitCode = 1;
});
