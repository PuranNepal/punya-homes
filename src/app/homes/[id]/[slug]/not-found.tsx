import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";

export default function ListingNotFound() {
  return (
    <Container className="py-16 text-center">
      <h1 className="text-3xl font-semibold">This home is no longer available.</h1>
      <p className="mt-3">It may have sold or been taken off the market.</p>
      <div className="mt-8">
        <Button href="/search" size="lg">
          Search homes
        </Button>
      </div>
    </Container>
  );
}
