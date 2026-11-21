"use client";

import { ErrorState } from "@/components/layout/ErrorState";

export default function SearchError({ retry }: { error: unknown; retry: () => void; reset?: () => void }) {
  return <ErrorState title="We couldn't load homes right now." retry={retry} />;
}
