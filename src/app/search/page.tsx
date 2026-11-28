import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { EmptyResults } from "@/components/search/EmptyResults";
import { FilterSheet } from "@/components/search/FilterSheet";
import { Pagination } from "@/components/search/Pagination";
import { ResultsHeader } from "@/components/search/ResultsHeader";
import { resolveTileConfig, toMapPins } from "@/components/search/map-pins";
import { SearchFilters } from "@/components/search/SearchFilters";
import { SearchMapLoader } from "@/components/search/SearchMapLoader";
import { SaveSearchDialog } from "@/components/search/SaveSearchDialog";
import { SearchResults } from "@/components/search/SearchResults";
import { SortSelect } from "@/components/search/SortSelect";
import { ViewToggle } from "@/components/search/ViewToggle";
import { Container } from "@/components/ui/Container";
import { MARKETS } from "@/config/markets";
import { hasActiveFilters, PAGE_SIZE, parseSearchParams, toQueryString, type ParsedSearch } from "@/domain/search-params";
import { describeSearch } from "@/domain/search-summary";
import { getEnv } from "@/server/config/env";
import { getSigningSecret, issueFormToken } from "@/server/security/form-token";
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
  const tile = resolveTileConfig(getEnv());
  const requested = parseSearchParams(raw, MARKETS);
  // Without an approved tile provider the map view is unavailable, so "view=map" falls back to the list.
  const parsed: ParsedSearch = tile ? requested : { ...requested, view: "list" };
  const service = getListingService();
  const [result, options] = await Promise.all([
    service.search({ ...parsed.criteria, pageSize: PAGE_SIZE }),
    service.getAvailableFilters(),
  ]);
  const totalPages = Math.ceil(result.total / PAGE_SIZE);

  const target = resolveSearchRedirect(raw, parsed, totalPages);
  if (target) redirect(target);

  const city = cityName(parsed.criteria.city);
  const filterKey = toQueryString(parsed); // remount the (closed) mobile sheet when the URL changes
  const locationSuggestions = [
    ...new Set([
      ...MARKETS.map((m) => m.name),
      ...MARKETS.flatMap((m) => m.zipCodes),
      ...options.neighborhoods,
    ]),
  ];
  const hrefForPage = (page: number) => {
    const qs = toQueryString({ ...parsed, criteria: { ...parsed.criteria, page } } satisfies ParsedSearch);
    return qs ? `/search?${qs}` : "/search";
  };

  return (
    <Container className="py-10">
      <h1 className="text-3xl font-semibold sm:text-4xl">
        {city ? `Homes for Sale in ${city}, TN` : "Search Homes in Middle Tennessee"}
      </h1>
      <div className="mt-6 hidden lg:block">
        <SearchFilters parsed={parsed} options={options} locationSuggestions={locationSuggestions} />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-wrap items-center gap-4">
          <FilterSheet
            key={filterKey}
            parsed={parsed}
            options={options}
            locationSuggestions={locationSuggestions}
            total={result.total}
          />
          <ResultsHeader total={result.total} page={result.page} totalPages={totalPages} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SaveSearchDialog
            query={toQueryString({ criteria: { ...parsed.criteria, page: 1 }, view: "list" })}
            defaultName={describeSearch(parsed.criteria, MARKETS)}
            initialToken={issueFormToken(getSigningSecret(getEnv()), new Date())}
          />
          {tile && <ViewToggle parsed={parsed} />}
          <SortSelect parsed={parsed} />
        </div>
      </div>
      <div className="mt-6">
        {result.listings.length === 0 ? (
          <EmptyResults hasFilters={hasActiveFilters(parsed.criteria)} />
        ) : (
          <>
            {parsed.view === "map" && tile && (
              <div className="mb-8">
                <SearchMapLoader pins={toMapPins(result.listings)} tile={tile} />
              </div>
            )}
            <SearchResults listings={result.listings} />
          </>
        )}
      </div>
      <Pagination page={result.page} totalPages={totalPages} hrefForPage={hrefForPage} />
    </Container>
  );
}
