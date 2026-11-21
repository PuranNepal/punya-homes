"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  BATH_OPTIONS,
  BED_OPTIONS,
  MAX_PRICE_OPTIONS,
  MIN_PRICE_OPTIONS,
} from "@/components/search/options";
import { Select } from "@/components/ui/Select";

export type QuickSearchValues = {
  location?: string;
  minPrice?: string;
  maxPrice?: string;
  beds?: string;
  baths?: string;
};

/** Builds a clean /search URL: trims values, drops blanks, `location` → `q`. */
export function buildSearchHref(values: QuickSearchValues): string {
  const params = new URLSearchParams();
  const entries: [string, string | undefined][] = [
    ["q", values.location],
    ["minPrice", values.minPrice],
    ["maxPrice", values.maxPrice],
    ["beds", values.beds],
    ["baths", values.baths],
  ];
  for (const [key, raw] of entries) {
    const value = raw?.trim();
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/search?${query}` : "/search";
}

/**
 * Uncontrolled on purpose: values are read from the form when it is submitted, so text typed
 * before the page finishes loading is never lost. Without JavaScript it still submits a GET to /search.
 */
export function QuickSearchForm() {
  const router = useRouter();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (name: string) => {
      const v = data.get(name);
      return typeof v === "string" ? v : undefined;
    };
    router.push(
      buildSearchHref({
        location: get("q"),
        minPrice: get("minPrice"),
        maxPrice: get("maxPrice"),
        beds: get("beds"),
        baths: get("baths"),
      }),
    );
  }

  return (
    <form
      role="search"
      aria-label="Find homes"
      action="/search"
      method="get"
      onSubmit={onSubmit}
      className="grid grid-cols-2 gap-3 rounded-2xl bg-white p-4 shadow-[var(--shadow-card)] lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] lg:items-end"
    >
      <div className="col-span-2 lg:col-span-1">
        <Input name="q" label="Location" placeholder="City, ZIP, address, or neighborhood" />
      </div>
      <Select name="minPrice" label="Min price" options={MIN_PRICE_OPTIONS} defaultValue="" />
      <Select name="maxPrice" label="Max price" options={MAX_PRICE_OPTIONS} defaultValue="" />
      <Select name="beds" label="Bedrooms" options={BED_OPTIONS} defaultValue="" />
      <Select name="baths" label="Bathrooms" options={BATH_OPTIONS} defaultValue="" />
      <Button type="submit" size="lg" className="col-span-2 lg:col-span-1">
        Search
      </Button>
    </form>
  );
}
