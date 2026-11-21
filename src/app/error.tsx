"use client";

import { ErrorState } from "@/components/layout/ErrorState";

/** Catches page errors anywhere below the root layout (e.g. city pages while the database is down). */
export default function RootError({ retry }: { error: unknown; retry: () => void; reset?: () => void }) {
  return <ErrorState title="Something went wrong." retry={retry} />;
}
