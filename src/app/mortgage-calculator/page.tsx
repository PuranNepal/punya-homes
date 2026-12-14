import type { Metadata } from "next";
import Link from "next/link";
import { MortgageCalculator } from "@/components/mortgage/MortgageCalculator";
import { priceFromParam } from "@/components/mortgage/price-param";
import { Container } from "@/components/ui/Container";

export const metadata: Metadata = {
  title: "Mortgage Calculator | Punya Homes",
  description:
    "Estimate a monthly mortgage payment for a home in Middle Tennessee, including taxes, insurance, and HOA dues.",
};

export default async function MortgageCalculatorPage({ searchParams }: PageProps<"/mortgage-calculator">) {
  const { price } = await searchParams;
  return (
    <Container className="py-12">
      <h1 className="text-4xl font-semibold sm:text-5xl">Mortgage Calculator</h1>
      <p className="mt-3 max-w-2xl text-lg">
        Get a rough idea of a monthly payment. Change any number to match your situation.
      </p>
      <div className="mt-10">
        <MortgageCalculator initialPrice={priceFromParam(price)} />
      </div>
      <p className="mt-10">
        <Link href="/contact?type=consultation" className="font-semibold text-navy-900 underline underline-offset-4">
          Talk with Punya about buying
        </Link>
      </p>
    </Container>
  );
}
