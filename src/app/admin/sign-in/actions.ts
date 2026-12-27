"use server";

import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { normalizeEmail } from "@/domain/inquiry";
import { ADMIN_SESSION_COOKIE, consumeSignInToken, requestSignIn } from "@/server/admin/auth";
import { getEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import { getEmailProvider } from "@/server/email/email-provider";
import { getSigningSecret } from "@/server/security/form-token";
import { clientIp, hashIp } from "@/server/security/ip";
import { createMemoryRateLimiter } from "@/server/security/rate-limit";
import { getSiteSettings } from "@/server/settings/settings-store";

export type SignInState = { status: "idle" } | { status: "sent" };

const WINDOW_MS = 15 * 60_000;
const ipLimiter = createMemoryRateLimiter({ limit: 5, windowMs: WINDOW_MS });
const emailLimiter = createMemoryRateLimiter({ limit: 3, windowMs: WINDOW_MS });

/**
 * Answers `{ status: "sent" }` for every input (admin or not, valid or not, rate limited or not) and
 * does the real work after the response, so neither the message nor the timing reveals who is an admin.
 * Never logs the email or the token.
 */
export async function requestSignInAction(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const neutral: SignInState = { status: "sent" };
  const raw = formData.get("email");
  const parsed = z.email().max(254).safeParse(typeof raw === "string" ? raw.trim() : "");
  if (!parsed.success) return neutral;
  const email = normalizeEmail(parsed.data);

  const now = new Date();
  try {
    const env = getEnv();
    const ipHash = hashIp(clientIp(await headers()), getSigningSecret(env));
    const ipOk = ipHash ? ipLimiter.hit(`ip:${ipHash}`, now.getTime()).allowed : true;
    const emailOk = emailLimiter.hit(`email:${email}`, now.getTime()).allowed;
    if (!ipOk || !emailOk) return neutral;

    after(async () => {
      try {
        const settings = await getSiteSettings();
        await requestSignIn({ db: getDb(), env, email: getEmailProvider(env), settings, now }, email);
      } catch {
        console.error("Admin sign-in request failed");
      }
    });
  } catch {
    console.error("Admin sign-in request failed");
  }
  return neutral;
}

/** POST from the verify page's button. Opening the link alone never signs anyone in. */
export async function completeSignInAction(formData: FormData): Promise<void> {
  const raw = formData.get("token");
  const token = typeof raw === "string" ? raw : "";
  let session: Awaited<ReturnType<typeof consumeSignInToken>> = null;
  try {
    session = await consumeSignInToken(getDb(), getEnv(), token, new Date());
  } catch {
    console.error("Admin sign-in failed");
  }
  if (!session) redirect("/admin/sign-in?error=expired");
  (await cookies()).set(ADMIN_SESSION_COOKIE, session.sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/admin",
    secure: process.env.NODE_ENV === "production",
    expires: session.expiresAt,
  });
  redirect("/admin");
}
