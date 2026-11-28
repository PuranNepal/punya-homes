// Runs the outbox once: `pnpm outbox:run`. Imports only pure modules (tsx cannot load `server-only`).
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { SITE_DEFAULTS } from "../src/config/site-defaults";
import { PrismaClient } from "../src/generated/prisma/client";
import { LocalCrmProvider } from "../src/server/crm/local-crm";
import { parseEnv } from "../src/server/config/env";
import { pgAdapterConfig } from "../src/server/db/pool-config";
import { getEmailProvider } from "../src/server/email/email-provider";
import { processOutbox } from "../src/server/leads/process-outbox";
import { getSigningSecret } from "../src/server/security/signing-secret";

config({ path: ".env.local" });
config();

async function main() {
  // A local developer tool: unless NODE_ENV says otherwise, treat it like `next dev` so the default
  // email provider matches the dev server's (file, viewable at /dev/mail).
  const env = parseEnv({ ...process.env, NODE_ENV: process.env.NODE_ENV ?? "development" });
  const db = new PrismaClient({ adapter: new PrismaPg(pgAdapterConfig(process.env)) });
  try {
    // Phase 1 settings are typed defaults, matching getSiteSettings().
    const result = await processOutbox({
      db,
      email: getEmailProvider(env),
      crm: new LocalCrmProvider(),
      settings: SITE_DEFAULTS,
      agentEmail: env.AGENT_NOTIFICATION_EMAIL ?? null,
      links: { secret: getSigningSecret(env), site: env },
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
