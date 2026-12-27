import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { completeSignInAction } from "../actions";

export const dynamic = "force-dynamic";

/** A GET never consumes the token (mail scanners prefetch links); the button POSTs it. */
export default async function AdminVerifyPage({ searchParams }: PageProps<"/admin/sign-in/verify">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  return (
    <Container className="py-12">
      <h1 className="font-serif text-3xl text-navy-900">Admin sign-in</h1>
      {value ? (
        <form action={completeSignInAction} className="mt-6">
          <input type="hidden" name="token" value={value} />
          <Button type="submit">Sign in to Punya Homes admin</Button>
        </form>
      ) : (
        <p className="mt-4">
          That sign-in link has expired or was already used.{" "}
          <Link href="/admin/sign-in" className="underline">
            Request a new one.
          </Link>
        </p>
      )}
    </Container>
  );
}
