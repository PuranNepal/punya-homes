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
