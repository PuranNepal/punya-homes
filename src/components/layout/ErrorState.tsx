"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

/** Friendly error screen. "Try again" re-fetches the failed page (Next's retry()). */
export function ErrorState({ title, retry }: { title: string; retry: () => void }) {
  return (
    <Container className="py-20 text-center">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-3">Please try again in a moment.</p>
      <div className="mt-6">
        <Button onClick={() => retry()}>Try again</Button>
      </div>
    </Container>
  );
}
