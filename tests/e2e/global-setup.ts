import { rm } from "node:fs/promises";
import path from "node:path";

/**
 * Empties the local dev mail folder before each e2e run.
 *
 * /dev/mail reads every saved message on each request, and tests poll it while they wait for an email.
 * Left to pile up across runs, the folder makes that page slow enough that the tests time out, even
 * though the mail itself was sent. Everything in it is local development mail, recreated on the next send.
 */
export default async function globalSetup(): Promise<void> {
  await rm(path.join(process.cwd(), ".dev-mail"), { recursive: true, force: true });
}
