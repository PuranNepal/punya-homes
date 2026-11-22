import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnv, isDevServer } from "@/server/config/env";
import { DEV_MAIL_DIR } from "@/server/email/email-provider";
import { listStoredEmails } from "@/server/email/file-email";

export const dynamic = "force-dynamic";

export default async function DevMailPage() {
  // Dev server only: a hosted demo runs APP_MODE=development too, and these pages show visitors' details.
  if (!isDevServer(getEnv())) notFound();
  const emails = await listStoredEmails(DEV_MAIL_DIR);
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Dev mail</h1>
      <p className="mt-1 text-sm">Messages written by the file email provider. Development only.</p>
      {emails.length === 0 ? (
        <p className="mt-6">No messages yet.</p>
      ) : (
        <table className="mt-6 w-full text-left text-sm">
          <thead>
            <tr>
              <th className="py-2 pr-4">Time</th>
              <th className="py-2 pr-4">To</th>
              <th className="py-2">Subject</th>
            </tr>
          </thead>
          <tbody>
            {emails.map((m) => (
              <tr key={m.id} className="border-t">
                <td className="py-2 pr-4">{new Date(m.sentAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}</td>
                <td className="py-2 pr-4">{m.to}</td>
                <td className="py-2">
                  <Link href={`/dev/mail/${m.id}`} className="underline">
                    {m.subject}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
