import { redirect } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { getAdmin } from "@/server/admin/session";
import { getEnv, isDevServer } from "@/server/config/env";
import { requestSignInAction } from "./actions";
import { SignInForm } from "./SignInForm";

export const dynamic = "force-dynamic";

export default async function AdminSignInPage({ searchParams }: PageProps<"/admin/sign-in">) {
  if (await getAdmin()) redirect("/admin");
  const params = await searchParams;
  const env = getEnv();
  const expired = params.error === "expired";
  const signedOut = params["signed-out"] === "1";
  const noAdmins = isDevServer(env) && env.ADMIN_EMAILS.length === 0;

  return (
    <Container className="py-12">
      <h1 className="font-serif text-3xl text-navy-900">Admin sign-in</h1>
      {signedOut && (
        <p role="status" className="mt-4">
          You&apos;re signed out.
        </p>
      )}
      {expired && (
        <p role="alert" className="mt-4 text-red-700">
          That sign-in link has expired or was already used. Request a new one.
        </p>
      )}
      {noAdmins && <p className="mt-4">No admin emails are configured. Set ADMIN_EMAILS in .env.local.</p>}
      <div className="mt-6">
        <SignInForm action={requestSignInAction} />
      </div>
    </Container>
  );
}
