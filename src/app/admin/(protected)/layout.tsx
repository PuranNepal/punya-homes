import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import { Container } from "@/components/ui/Container";
import { requireAdmin } from "@/server/admin/session";
import { getEnv, isDevServer } from "@/server/config/env";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

// Each page also calls requireAdmin(): layouts do not re-run on every client navigation.
export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  return (
    <>
      <AdminNav email={admin.email} showDevTools={isDevServer(getEnv())} signOut={signOutAction} />
      <Container className="py-8">{children}</Container>
    </>
  );
}
