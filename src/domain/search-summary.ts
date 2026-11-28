import type { Market } from "@/config/markets";
import { formatPropertyType } from "./format";
import type { SearchCriteria } from "./search";

const MAX_LENGTH = 80;

function money(n: number): string {
  if (n >= 1_000_000) return `$${Number((n / 1_000_000).toFixed(2))}M`;
  return `$${Math.round(n / 1000)}k`;
}

/** Short, human name for a saved search, e.g. "Franklin · 3+ beds · up to $600k". */
export function describeSearch(c: SearchCriteria, markets: Market[]): string {
  const parts: string[] = [];
  const city = markets.find((m) => m.slug === c.city)?.name;
  if (city) parts.push(city);
  else if (c.q) parts.push(c.q);

  if (c.minPrice !== undefined && c.maxPrice !== undefined) parts.push(`${money(c.minPrice)}–${money(c.maxPrice)}`);
  else if (c.maxPrice !== undefined) parts.push(`up to ${money(c.maxPrice)}`);
  else if (c.minPrice !== undefined) parts.push(`from ${money(c.minPrice)}`);

  if (c.minBeds) parts.push(`${c.minBeds}+ beds`);
  if (c.minBaths) parts.push(`${c.minBaths}+ baths`);
  if (c.propertyTypes?.length === 1) parts.push(formatPropertyType(c.propertyTypes[0]!));
  else if (c.propertyTypes && c.propertyTypes.length > 1) parts.push(`${c.propertyTypes.length} home types`);

  const text = parts.length ? parts.join(" · ") : "All homes";
  return text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH - 1)}…` : text;
}
