import Link from "next/link";
import { Container } from "@/components/ui/Container";

/** Shown for any bad, expired, or revoked alert link. Reveals nothing about why. */
export function InvalidLink() {
  return (
    <Container className="py-16">
      <h1 className="text-3xl font-semibold">This link is no longer valid.</h1>
      <p className="mt-4">You can ask for a new link to manage your home alerts.</p>
      <p className="mt-6">
        <Link
          href="/alerts/manage"
          className="inline-flex min-h-11 items-center rounded-full bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-700"
        >
          Request a new link
        </Link>
      </p>
    </Container>
  );
}
