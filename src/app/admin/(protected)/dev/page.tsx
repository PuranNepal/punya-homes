import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DevTools } from "@/components/admin/DevTools";
import { requireAdmin } from "@/server/admin/session";
import { getEnv, isDevServer } from "@/server/config/env";
import { processOutboxAction, reseedDemoAction, runAlertsAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dev tools", robots: { index: false, follow: false } };

export default async function AdminDevPage() {
  if (!isDevServer(getEnv())) notFound();
  await requireAdmin();
  return (
    <>
      <h1 className="font-serif text-3xl text-navy-900">Dev tools</h1>
      <p className="mt-2 text-charcoal">Development only. These tools are not available on any hosted site.</p>
      <DevTools
        tools={[
          { label: "Run saved-search alerts", action: runAlertsAction },
          { label: "Process email outbox", action: processOutboxAction },
          { label: "Reseed demo listings", action: reseedDemoAction },
        ]}
      />
    </>
  );
}
