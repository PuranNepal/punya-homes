import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyResults } from "@/components/search/EmptyResults";
import { Pagination } from "@/components/search/Pagination";
import { ResultsHeader } from "@/components/search/ResultsHeader";
import { SearchResults } from "@/components/search/SearchResults";
import { SortSelect } from "@/components/search/SortSelect";
import { Container } from "@/components/ui/Container";
import { MARKETS } from "@/config/markets";
import { hasActiveFilters, PAGE_SIZE, parseSearchParams, toQueryString, type ParsedSearch } from "@/domain/search-params";
import { getListingService } from "@/server/listings/listing-service";
import { resolveSearchRedirect } from "./canonical";

function cityName(slug: string | undefined): string | undefined {
  return MARKETS.find((m) => m.slug === slug)?.name;
}

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const city = cityName(parseSearchParams(await searchParams, MARKETS).criteria.city);
  return { title: city ? `Homes for Sale in ${city}, TN | Punya Homes` : "Search Homes | Punya Homes" };
}

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const raw = await searchParams;
  const parsed = parseSearchParams(raw, MARKETS);
  const result = await getListingService().search({ ...parsed.criteria, pageSize: PAGE_SIZE });
  const totalPages = Math.ceil(result.total / PAGE_SIZE);

  const target = resolveSearchRedirect(raw, parsed, totalPages);
  if (target) redirect(target);

  const city = cityName(parsed.criteria.city);
  const hrefForPage = (page: number) => {
    const qs = toQueryString({ ...parsed, criteria: { ...parsed.criteria, page } } satisfies ParsedSearch);
    return qs ? `/search?${qs}` : "/search";
  };

  return (
    <Container className="py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">
        {city ? `Homes for Sale in ${city}, TN` : "Search Homes in Middle Tennessee"}
      </h1>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <ResultsHeader total={result.total} page={result.page} totalPages={totalPages} />
        <SortSelect parsed={parsed} />
      </div>
      <div className="mt-6">
        {result.listings.length === 0 ? (
          <EmptyResults hasFilters={hasActiveFilters(parsed.criteria)} />
        ) : (
          <SearchResults listings={result.listings} />
        )}
      </div>
      <Pagination page={result.page} totalPages={totalPages} hrefForPage={hrefForPage} />
    </Container>
  );
}
