import Link from "next/link";
import { Container } from "@/components/ui/Container";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/showings", label: "Showings" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/data-requests", label: "Data requests" },
] as const;

export function AdminNav({
  email,
  showDevTools,
  signOut,
}: {
  email: string;
  showDevTools: boolean;
  signOut: () => Promise<void>;
}) {
  return (
    <nav aria-label="Admin" className="border-b border-border bg-surface-muted">
      <Container className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="font-medium text-navy-900 underline-offset-4 hover:underline">
            {l.label}
          </Link>
        ))}
        {showDevTools && (
          <Link href="/admin/dev" className="font-medium text-navy-900 underline-offset-4 hover:underline">
            Dev tools
          </Link>
        )}
        <span className="ml-auto text-charcoal">{email}</span>
        <form action={signOut}>
          <button type="submit" className="min-h-11 rounded-full border border-navy-900 px-4 font-semibold text-navy-900">
            Sign out
          </button>
        </form>
      </Container>
    </nav>
  );
}
