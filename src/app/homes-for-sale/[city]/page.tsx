import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToConfirm } from "@/components/compliance/ToConfirm";
import { EmptyResults } from "@/components/search/EmptyResults";
import { SearchResults } from "@/components/search/SearchResults";
import { Button } from "@/components/ui/Button";
import { Container } from "@/components/ui/Container";
import { MARKETS, type Market } from "@/config/markets";
import { getEnv } from "@/server/config/env";
import { getListingService } from "@/server/listings/listing-service";

function marketFor(slug: string): Market | undefined {
  return MARKETS.find((m) => m.slug === slug);
}

export async function generateMetadata({ params }: PageProps<"/homes-for-sale/[city]">): Promise<Metadata> {
  const market = marketFor((await params).city);
  return { title: market ? `Homes for Sale in ${market.name}, TN | Punya Homes` : "Not found | Punya Homes" };
}

export default async function CityPage({ params }: PageProps<"/homes-for-sale/[city]">) {
  const market = marketFor((await params).city);
  if (!market) notFound();

  const { listings } = await getListingService().search({ city: market.slug, sort: "newest", pageSize: 12 });
  const showPlaceholders = getEnv().APP_MODE === "development";

  return (
    <Container className="py-12">
      <h1 className="text-4xl font-semibold sm:text-5xl">Homes for Sale in {market.name}, TN</h1>
      <p className="mt-3 text-lg">{market.county} County · Middle Tennessee</p>
      {showPlaceholders && (
        <p className="mt-4">
          <ToConfirm label={`${market.name} introduction`} />
        </p>
      )}
      <div className="mt-10">
        {listings.length === 0 ? <EmptyResults hasFilters={false} /> : <SearchResults listings={listings} />}
      </div>
      <div className="mt-10 text-center">
        <Button href={`/search?city=${market.slug}`} size="lg">
          See all {market.name} homes
        </Button>
      </div>
    </Container>
  );
}
