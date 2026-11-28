// Pure module (no `server-only`): also used by scripts/process-outbox.ts under tsx.
import type { AppEnv } from "@/server/config/env";
import { FileEmailProvider } from "./file-email";

export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  tag: string;
  /** Stable per logical message (the outbox event id). A provider uses it so a resend never duplicates. */
  idempotencyKey?: string;
  /** Extra headers, e.g. List-Unsubscribe. Values must already be header-safe. */
  headers?: Record<string, string>;
};

export interface EmailProvider {
  readonly key: string;
  send(msg: EmailMessage): Promise<void>;
}

export const DEV_MAIL_DIR = ".dev-mail";

/** "file" writes to .dev-mail/; "none" means no provider is configured (messages are skipped). */
export function getEmailProvider(env: AppEnv): EmailProvider | null {
  switch (env.EMAIL_PROVIDER) {
    case "file":
      return new FileEmailProvider(DEV_MAIL_DIR, env.EMAIL_FROM);
    default:
      return null;
  }
}
