// Pure module (no `server-only`) so integration tests can import it. Tokens are secrets: they are
// never logged and only their SHA-256 hashes are stored.
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import type { SiteSettings } from "@/config/site-defaults";
import type { AppEnv } from "@/server/config/env";
import { siteUrl } from "@/server/alerts/tokens";
import type { EmailProvider } from "@/server/email/email-provider";
import { adminSignInEmail } from "@/server/email/templates";

export const ADMIN_SESSION_COOKIE = "punya_admin";
export const SIGN_IN_TOKEN_TTL_MS = 15 * 60_000;
export const ADMIN_SESSION_TTL_MS = 12 * 3_600_000;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isAdminEmail(env: Pick<AppEnv, "ADMIN_EMAILS">, email: string): boolean {
  return env.ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

type RequestDeps = {
  db: PrismaClient;
  env: Pick<AppEnv, "ADMIN_EMAILS" | "SITE_URL">;
  email: EmailProvider | null;
  settings: SiteSettings;
  now: Date;
};

/** Emails a single-use sign-in link to an allowed admin. Callers must answer identically whatever this returns. */
export async function requestSignIn(deps: RequestDeps, rawEmail: string): Promise<{ sent: boolean }> {
  const email = rawEmail.trim().toLowerCase();
  if (!isAdminEmail(deps.env, email)) return { sent: false };
  if (!deps.email) {
    console.warn("Admin sign-in link not sent: no email provider configured");
    return { sent: false };
  }
  const token = newToken();
  await deps.db.adminSignInToken.create({
    data: {
      tokenHash: hashToken(token),
      email,
      expiresAt: new Date(deps.now.getTime() + SIGN_IN_TOKEN_TTL_MS),
    },
  });
  const url = siteUrl(deps.env, `/admin/sign-in/verify?token=${token}`);
  await deps.email.send({ to: email, ...adminSignInEmail({ url }, deps.settings) });
  return { sent: true };
}

/** Trades a sign-in token for a session. The token works once, atomically. */
export async function consumeSignInToken(
  db: PrismaClient,
  env: Pick<AppEnv, "ADMIN_EMAILS">,
  token: string,
  now: Date,
): Promise<{ sessionToken: string; expiresAt: Date } | null> {
  if (typeof token !== "string" || token.length === 0 || token.length > 200) return null;
  const tokenHash = hashToken(token);
  const marked = await db.adminSignInToken.updateMany({
    where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (marked.count !== 1) return null;
  const row = await db.adminSignInToken.findUnique({ where: { tokenHash } });
  if (!row || !isAdminEmail(env, row.email)) return null;
  const sessionToken = newToken();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);
  await db.adminSession.create({ data: { tokenHash: hashToken(sessionToken), email: row.email, expiresAt } });
  return { sessionToken, expiresAt };
}

/** The signed-in admin, or null: missing or unknown token, expired session, or email no longer allowed. */
export async function findAdminSession(
  db: PrismaClient,
  env: Pick<AppEnv, "ADMIN_EMAILS">,
  sessionToken: string | undefined,
  now: Date,
): Promise<{ email: string } | null> {
  if (!sessionToken) return null;
  const row = await db.adminSession.findUnique({ where: { tokenHash: hashToken(sessionToken) } });
  if (!row || row.expiresAt.getTime() <= now.getTime()) return null;
  if (!isAdminEmail(env, row.email)) return null;
  return { email: row.email };
}

export async function endAdminSession(db: PrismaClient, sessionToken: string | undefined): Promise<void> {
  if (!sessionToken) return;
  await db.adminSession.deleteMany({ where: { tokenHash: hashToken(sessionToken) } });
}
