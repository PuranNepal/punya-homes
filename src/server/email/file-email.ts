import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { EmailMessage, EmailProvider } from "./email-provider";

export type StoredEmail = EmailMessage & { id: string; from: string | null; sentAt: string };

/** Development provider: writes each message to `{dir}/{id}.json` instead of sending it. */
export class FileEmailProvider implements EmailProvider {
  readonly key = "file";
  constructor(
    private readonly dir: string,
    private readonly from: string | null = null,
  ) {}

  async send(msg: EmailMessage): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const id = `${Date.now()}-${randomUUID().slice(0, 8)}`;
    const stored: StoredEmail = { ...msg, id, from: this.from, sentAt: new Date().toISOString() };
    await writeFile(path.join(this.dir, `${id}.json`), JSON.stringify(stored, null, 2), "utf8");
  }
}

const SAFE_ID = /^[A-Za-z0-9-]+$/;

/** Lists stored messages, newest first. Missing directory means none. */
export async function listStoredEmails(dir: string): Promise<StoredEmail[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: StoredEmail[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      out.push(JSON.parse(await readFile(path.join(dir, name), "utf8")) as StoredEmail);
    } catch {
      // ignore unreadable files
    }
  }
  return out.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

export async function readStoredEmail(dir: string, id: string): Promise<StoredEmail | null> {
  if (!SAFE_ID.test(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(dir, `${id}.json`), "utf8")) as StoredEmail;
  } catch {
    return null;
  }
}
