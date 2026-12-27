import "server-only";
import { LocalCrmProvider } from "@/server/crm/local-crm";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getEmailProvider } from "@/server/email/email-provider";
import { getSigningSecret } from "@/server/security/signing-secret";
import { getSiteSettings } from "@/server/settings/settings-store";
import { processOutbox, type ProcessOutboxResult } from "./process-outbox";

export { processOutbox };
export type { ProcessOutboxDeps, ProcessOutboxResult } from "./process-outbox";

/** Processes due outbox events once with the app's real providers. */
export async function runOutboxNow(): Promise<ProcessOutboxResult> {
  const env = getEnv();
  return processOutbox({
    db: getDb(),
    email: getEmailProvider(env),
    crm: new LocalCrmProvider(),
    settings: await getSiteSettings(),
    agentEmail: env.AGENT_NOTIFICATION_EMAIL ?? null,
    links: { secret: getSigningSecret(env), site: env },
  });
}
