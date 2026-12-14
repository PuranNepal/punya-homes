import Link from "next/link";
import { ReviewNotice } from "@/components/compliance/ReviewNotice";
import { Container } from "@/components/ui/Container";
import type { ContentSection } from "@/content/legal";

/** A plain text page: heading, a review notice, and sections of paragraphs with optional links. */
export function ContentPage({ title, notice, sections }: { title: string; notice: string; sections: ContentSection[] }) {
  return (
    <Container className="py-12">
      <div className="max-w-3xl">
        <h1 className="text-4xl font-semibold sm:text-5xl">{title}</h1>
        <div className="mt-6">
          <ReviewNotice>{notice}</ReviewNotice>
        </div>
        <div className="mt-10 flex flex-col gap-8">
          {sections.map((s) => (
            <section key={s.heading}>
              <h2 className="text-2xl font-semibold">{s.heading}</h2>
              {s.body.map((p) => (
                <p key={p} className="mt-3">
                  {p}
                </p>
              ))}
              {s.links && (
                <ul className="mt-3 flex flex-col gap-1">
                  {s.links.map((l) => (
                    <li key={l.href}>
                      <Link href={l.href} className="font-semibold text-navy-900 underline underline-offset-4">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </Container>
  );
}
