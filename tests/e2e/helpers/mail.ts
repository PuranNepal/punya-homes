import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect } from "@playwright/test";

export const MAIL_TIMEOUT_MS = 20_000;

export type StoredMail = {
  to: string;
  subject: string;
  text: string;
  tag: string;
  sentAt?: string;
  headers?: Record<string, string>;
};

/** Messages the dev file provider wrote for one recipient. */
export function mailsTo(to: string): StoredMail[] {
  const dir = path.join(process.cwd(), ".dev-mail");
  let names: string[] = [];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const out: StoredMail[] = [];
  for (const name of names) {
    try {
      const m = JSON.parse(readFileSync(path.join(dir, name), "utf8")) as StoredMail;
      if (m.to === to) out.push(m);
    } catch {
      // a file being written right now
    }
  }
  return out;
}

export async function waitForMail(to: string, tag: string, count = 1): Promise<StoredMail[]> {
  await expect.poll(() => mailsTo(to).filter((m) => m.tag === tag).length, { timeout: MAIL_TIMEOUT_MS }).toBeGreaterThanOrEqual(count);
  return mailsTo(to).filter((m) => m.tag === tag);
}

/** Waits for a message to `to` with this subject that was sent at or after `since`; returns the newest. */
export async function waitForMailSince(to: string, subject: string, since: Date): Promise<StoredMail> {
  const find = () =>
    mailsTo(to)
      .filter((m) => m.subject === subject && m.sentAt && new Date(m.sentAt).getTime() >= since.getTime())
      .sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))[0];
  await expect.poll(() => Boolean(find()), { timeout: MAIL_TIMEOUT_MS }).toBe(true);
  return find()!;
}

/** The path (with query) of the first link in the email text that contains `route`. */
export function linkIn(text: string, route: string): string {
  const url = new RegExp(`https?://[^\\s]+${route}[^\\s]+`).exec(text)?.[0];
  if (!url) throw new Error(`no ${route} link in the email`);
  const u = new URL(url);
  return u.pathname + u.search;
}
