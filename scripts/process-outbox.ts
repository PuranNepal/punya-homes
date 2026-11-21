// Runs the outbox once: `pnpm outbox:run`. Imports only pure modules (tsx cannot load `server-only`).
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { SITE_DEFAULTS } from "../src/config/site-defaults";
import { PrismaClient } from "../src/generated/prisma/client";
import { LocalCrmProvider } from "../src/server/crm/local-crm";
import { parseEnv } from "../src/server/config/env";
import { getEmailProvider } from "../src/server/email/email-provider";
import { processOutbox } from "../src/server/leads/process-outbox";

config({ path: ".env.local" });
config();

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set. See docs/SETUP.md.");
  const env = parseEnv(process.env);
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    // Phase 1 settings are typed defaults, matching getSiteSettings().
    const result = await processOutbox({
      db,
      email: getEmailProvider(env),
      crm: new LocalCrmProvider(),
      settings: SITE_DEFAULTS,
      agentEmail: env.AGENT_NOTIFICATION_EMAIL ?? null,
    });
    console.log(`Outbox: ${result.done} done, ${result.retried} retried, ${result.failed} failed.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "outbox run failed");
  process.exitCode = 1;
});
