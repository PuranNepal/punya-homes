import { Container } from "@/components/ui/Container";

export function ComingSoon({ title }: { title: string }) {
  return (
    <Container className="py-20">
      <h1 className="text-4xl font-semibold">{title}</h1>
      <p className="mt-4 text-lg">This page is coming in a later build phase.</p>
    </Container>
  );
}
