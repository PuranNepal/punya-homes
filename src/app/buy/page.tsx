import type { Metadata } from "next";
import Link from "next/link";
import { ReviewNotice } from "@/components/compliance/ReviewNotice";
import { Container } from "@/components/ui/Container";
import { BUY_STEPS, GUIDE_REVIEW_NOTICE } from "@/content/legal";

export const metadata: Metadata = {
  title: "Buy a Home | Punya Homes",
  description: "The steps to buying a home in Middle Tennessee, from the first conversation to closing.",
};

export default async function BuyPage() {
  return (
    <Container className="py-12">
      <div className="max-w-3xl">
        <h1 className="text-4xl font-semibold sm:text-5xl">Buy a Home</h1>
        <p className="mt-3 text-lg">What to expect, step by step, when you buy a home with Punya.</p>
        <div className="mt-6">
          <ReviewNotice>{GUIDE_REVIEW_NOTICE}</ReviewNotice>
        </div>
        <ol aria-label="Steps to buying a home" className="mt-10 flex flex-col gap-8">
          {BUY_STEPS.map((step, i) => (
            <li key={step.heading} className="flex gap-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-navy-900 font-semibold text-white"
              >
                {i + 1}
              </span>
              <div>
                <h2 className="text-2xl font-semibold">{step.heading}</h2>
                {step.body.map((p) => (
                  <p key={p} className="mt-2">
                    {p}
                  </p>
                ))}
                {step.links?.map((l) => (
                  <p key={l.href} className="mt-2">
                    <Link href={l.href} className="font-semibold text-navy-900 underline underline-offset-4">
                      {l.label}
                    </Link>
                  </p>
                ))}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Container>
  );
}
