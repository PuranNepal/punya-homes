import type { Metadata } from "next";
import { SavedHomesView } from "@/components/saved/SavedHomesView";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Saved homes | Punya Homes",
  robots: { index: false },
};

export default function SavedPage() {
  return (
    <Container className="py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">Saved homes</h1>
      <SavedHomesView sendForm={null} />
    </Container>
  );
}
