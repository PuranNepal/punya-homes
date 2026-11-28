import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEnv, isDevServer } from "@/server/config/env";
import { DEV_MAIL_DIR } from "@/server/email/email-provider";
import { readStoredEmail } from "@/server/email/file-email";

export const dynamic = "force-dynamic";

export default async function DevMailMessagePage({ params }: { params: Promise<{ id: string }> }) {
  // Dev server only: a hosted demo runs APP_MODE=development too, and these pages show visitors' details.
  if (!isDevServer(getEnv())) notFound();
  const { id } = await params;
  const mail = await readStoredEmail(DEV_MAIL_DIR, id);
  if (!mail) notFound();
  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <Link href="/dev/mail" className="text-sm underline">
        All messages
      </Link>
      <h1 className="mt-2 text-2xl font-semibold">{mail.subject}</h1>
      <p className="text-sm">
        To {mail.to} · {new Date(mail.sentAt).toLocaleString("en-US", { timeZone: "America/Chicago" })}
      </p>
      {mail.headers && Object.keys(mail.headers).length > 0 && (
        <>
          <h2 className="mt-6 font-semibold">Headers</h2>
          <dl className="mt-2 text-sm">
            {Object.entries(mail.headers).map(([k, v]) => (
              <div key={k} className="break-all">
                <dt className="inline font-medium">{k}:</dt> <dd className="inline">{v}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <h2 className="mt-6 font-semibold">HTML</h2>
      <iframe sandbox="" srcDoc={mail.html} title="Email HTML preview" className="mt-2 h-96 w-full border" />
      <h2 className="mt-6 font-semibold">Text</h2>
      <pre className="mt-2 whitespace-pre-wrap text-sm">{mail.text}</pre>
    </main>
  );
}
