import Link from "next/link";

/** Inline version of the invalid-link copy, for a link that stopped working while the page was open. */
export function InvalidLinkMessage() {
  return (
    <div role="alert" className="space-y-4">
      <p>This link is no longer valid.</p>
      <Link href="/alerts/manage" className="underline underline-offset-4">
        Request a new link
      </Link>
    </div>
  );
}
