import { afterAll, beforeEach, describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { parseEnv } from "@/server/config/env";
import { getDb } from "@/server/db/client";
import type { EmailMessage, EmailProvider } from "@/server/email/email-provider";
import {
  consumeSignInToken,
  endAdminSession,
  findAdminSession,
  hashToken,
  requestSignIn,
  ADMIN_SESSION_TTL_MS,
  SIGN_IN_TOKEN_TTL_MS,
} from "@/server/admin/auth";

const db = getDb();
const env = parseEnv({ ADMIN_EMAILS: "admin@example.test" });
const noAdminEnv = parseEnv({ ADMIN_EMAILS: "" });
const now = new Date("2026-12-27T12:00:00Z");

function fakeProvider(): EmailProvider & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  return {
    key: "fake",
    sent,
    async send(msg) {
      sent.push(msg);
    },
  };
}

function tokenFrom(msg: EmailMessage): string {
  const m = /\/admin\/sign-in\/verify\?token=([A-Za-z0-9_-]+)/.exec(msg.text);
  if (!m?.[1]) throw new Error("no token in email");
  return m[1];
}

async function signIn(): Promise<string> {
  const email = fakeProvider();
  await requestSignIn({ db, env, email, settings: SITE_DEFAULTS, now }, "admin@example.test");
  return tokenFrom(email.sent[0]!);
}

beforeEach(async () => {
  await db.adminSession.deleteMany();
  await db.adminSignInToken.deleteMany();
});

afterAll(async () => {
  await db.$disconnect();
});

describe("requestSignIn", () => {
  test("emails a link to an admin, storing only the hash", async () => {
    const email = fakeProvider();
    const r = await requestSignIn({ db, env, email, settings: SITE_DEFAULTS, now }, "  Admin@Example.test ");
    expect(r).toEqual({ sent: true });
    expect(email.sent).toHaveLength(1);
    expect(email.sent[0]!.to).toBe("admin@example.test");
    expect(email.sent[0]!.text).toContain("/admin/sign-in/verify?token=");
    const token = tokenFrom(email.sent[0]!);
    const rows = await db.adminSignInToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).not.toBe(token);
    expect(rows[0]!.tokenHash).toBe(hashToken(token));
    expect(rows[0]!.email).toBe("admin@example.test");
    expect(rows[0]!.expiresAt.getTime()).toBe(now.getTime() + SIGN_IN_TOKEN_TTL_MS);
  });

  test("sends and stores nothing for a non-admin", async () => {
    const email = fakeProvider();
    const r = await requestSignIn({ db, env, email, settings: SITE_DEFAULTS, now }, "other@example.test");
    expect(r).toEqual({ sent: false });
    expect(email.sent).toHaveLength(0);
    expect(await db.adminSignInToken.count()).toBe(0);
  });

  test("stores nothing with no provider", async () => {
    const r = await requestSignIn({ db, env, email: null, settings: SITE_DEFAULTS, now }, "admin@example.test");
    expect(r).toEqual({ sent: false });
    expect(await db.adminSignInToken.count()).toBe(0);
  });
});

describe("consumeSignInToken", () => {
  test("returns a session that findAdminSession accepts", async () => {
    const token = await signIn();
    const s = await consumeSignInToken(db, env, token, now);
    expect(s).not.toBeNull();
    expect(s!.expiresAt.getTime()).toBe(now.getTime() + ADMIN_SESSION_TTL_MS);
    expect(await findAdminSession(db, env, s!.sessionToken, now)).toEqual({ email: "admin@example.test" });
    const rows = await db.adminSession.findMany();
    expect(rows[0]!.tokenHash).toBe(hashToken(s!.sessionToken));
    expect(rows[0]!.tokenHash).not.toBe(s!.sessionToken);
  });

  test("a token works once", async () => {
    const token = await signIn();
    expect(await consumeSignInToken(db, env, token, now)).not.toBeNull();
    expect(await consumeSignInToken(db, env, token, now)).toBeNull();
  });

  test("concurrent consumes yield exactly one session", async () => {
    const token = await signIn();
    const results = await Promise.all([consumeSignInToken(db, env, token, now), consumeSignInToken(db, env, token, now)]);
    expect(results.filter((r) => r !== null)).toHaveLength(1);
    expect(await db.adminSession.count()).toBe(1);
  });

  test("an expired token fails", async () => {
    const token = await signIn();
    expect(await consumeSignInToken(db, env, token, new Date(now.getTime() + SIGN_IN_TOKEN_TTL_MS + 1))).toBeNull();
  });

  test("a garbage token fails", async () => {
    expect(await consumeSignInToken(db, env, "garbage", now)).toBeNull();
  });

  test("fails and creates no session if the email is no longer an admin", async () => {
    const token = await signIn();
    expect(await consumeSignInToken(db, noAdminEnv, token, now)).toBeNull();
    expect(await db.adminSession.count()).toBe(0);
  });
});

describe("findAdminSession", () => {
  test("null after the session expires", async () => {
    const s = (await consumeSignInToken(db, env, await signIn(), now))!;
    expect(await findAdminSession(db, env, s.sessionToken, new Date(now.getTime() + ADMIN_SESSION_TTL_MS - 1))).not.toBeNull();
    expect(await findAdminSession(db, env, s.sessionToken, new Date(now.getTime() + ADMIN_SESSION_TTL_MS + 1))).toBeNull();
  });

  test("null when the email was removed from ADMIN_EMAILS", async () => {
    const s = (await consumeSignInToken(db, env, await signIn(), now))!;
    expect(await findAdminSession(db, noAdminEnv, s.sessionToken, now)).toBeNull();
  });

  test("null for undefined or unknown tokens", async () => {
    expect(await findAdminSession(db, env, undefined, now)).toBeNull();
    expect(await findAdminSession(db, env, "unknown", now)).toBeNull();
  });
});

describe("endAdminSession", () => {
  test("ends the session", async () => {
    const s = (await consumeSignInToken(db, env, await signIn(), now))!;
    await endAdminSession(db, s.sessionToken);
    expect(await findAdminSession(db, env, s.sessionToken, now)).toBeNull();
    await endAdminSession(db, undefined);
  });
});
