import type { ReactNode } from "react";
import Link from "next/link";
import { formatPrice } from "@/domain/format";
import type { Listing } from "@/domain/listing";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border pt-6">
      <h2 className="text-xl font-semibold text-navy-900">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="grid list-disc gap-1 pl-5 sm:grid-cols-2">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

const LEVEL_LABELS = { elementary: "Elementary", middle: "Middle", high: "High" } as const;

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

export function DetailSections({ listing }: { listing: Listing }) {
  const { attribution, timestamps } = listing;
  const lists: [string, string[] | undefined][] = [
    ["Interior features", listing.interiorFeatures],
    ["Exterior features", listing.exteriorFeatures],
    ["Parking", listing.parking],
    ["Heating & cooling", listing.heatingCooling],
  ];
  const hasPrice = listing.price !== null && listing.price > 0;

  return (
    <div className="flex flex-col gap-6">
      {listing.description && (
        <Section title="About this home">
          <p className="whitespace-pre-line">{listing.description}</p>
        </Section>
      )}
      {lists.map(([title, items]) =>
        items && items.length > 0 ? (
          <Section key={title} title={title}>
            <List items={items} />
          </Section>
        ) : null,
      )}
      {listing.hoaFeeMonthly !== undefined && listing.hoaFeeMonthly > 0 && (
        <Section title="HOA">
          <p>{formatPrice(listing.hoaFeeMonthly)} / month</p>
        </Section>
      )}
      {listing.taxAnnual !== undefined && listing.taxAnnual > 0 && (
        <Section title="Property taxes">
          <p>{formatPrice(listing.taxAnnual)} / year (estimate from listing data)</p>
        </Section>
      )}
      {listing.schools && listing.schools.length > 0 && (
        <Section title="Schools">
          <ul className="grid gap-1">
            {listing.schools.map((s) => (
              <li key={`${s.level}-${s.name}`}>
                {s.name} <span className="text-charcoal/70">({LEVEL_LABELS[s.level]})</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Listing details">
        <ul className="grid gap-1">
          {listing.mlsId && <li>MLS #{listing.mlsId}</li>}
          {timestamps.modifiedAt && <li>Last updated {formatDate(timestamps.modifiedAt)}</li>}
        </ul>
      </Section>
      <Section title="Listing attribution">
        {attribution.listingOfficeName && <p>Listing courtesy of {attribution.listingOfficeName}</p>}
        <p>{attribution.sourceName}</p>
      </Section>
      {hasPrice && (
        <p>
          <Link
            href={`/mortgage-calculator?price=${listing.price}`}
            className="font-semibold text-navy-900 underline underline-offset-4"
          >
            Estimate payment
          </Link>
        </p>
      )}
    </div>
  );
}
