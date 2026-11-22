import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { FileEmailProvider } from "@/server/email/file-email";

let dir: string | undefined;
afterEach(async () => {
  if (dir) await rm(dir, { recursive: true, force: true });
});

test("send writes one JSON file with the subject", async () => {
  dir = await mkdtemp(path.join(tmpdir(), "mail-"));
  await new FileEmailProvider(dir).send({ to: "a@example.com", subject: "Hi", text: "t", html: "<p>t</p>", tag: "x" });
  const files = await readdir(dir);
  expect(files).toHaveLength(1);
  const saved = JSON.parse(await readFile(path.join(dir, files[0]!), "utf8"));
  expect(saved.subject).toBe("Hi");
  expect(saved.to).toBe("a@example.com");
  expect(saved.text).toBe("t");
  expect(saved.html).toBe("<p>t</p>");
});

test("the same idempotency key twice writes one file (a resend overwrites, never duplicates)", async () => {
  dir = await mkdtemp(path.join(tmpdir(), "mail-"));
  const provider = new FileEmailProvider(dir);
  const msg = { to: "a@example.com", subject: "Hi", text: "t", html: "<p>t</p>", tag: "x", idempotencyKey: "evt-123" };
  await provider.send(msg);
  await provider.send({ ...msg, subject: "Hi again" });
  const files = await readdir(dir);
  expect(files).toHaveLength(1);
  expect(JSON.parse(await readFile(path.join(dir, files[0]!), "utf8")).subject).toBe("Hi again");
});

test("an unsafe idempotency key never escapes the mail directory", async () => {
  dir = await mkdtemp(path.join(tmpdir(), "mail-"));
  await new FileEmailProvider(dir).send({ to: "a@example.com", subject: "Hi", text: "t", html: "", tag: "x", idempotencyKey: "../evil" });
  const files = await readdir(dir);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/^[A-Za-z0-9-]+\.json$/);
});
