"use client";

import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

export default function SearchError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Container className="py-20 text-center">
      <h1 className="text-3xl font-semibold">We couldn&apos;t load homes right now.</h1>
      <p className="mt-3">Please try again in a moment.</p>
      <div className="mt-6">
        <Button onClick={reset}>Try again</Button>
      </div>
    </Container>
  );
}
