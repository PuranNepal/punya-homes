"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Select } from "@/components/ui/Select";
import { formatPropertyType, formatStatus } from "@/domain/format";
import type { ListingStatus, PropertyType } from "@/domain/listing";
import type { FilterOptions, SearchCriteria } from "@/domain/search";
import { toNumber } from "./filter-model";
import {
  BATH_OPTIONS,
  BED_OPTIONS,
  DOM_OPTIONS,
  GARAGE_OPTIONS,
  HOA_OPTIONS,
  LOT_OPTIONS,
  MAX_PRICE_OPTIONS,
  MIN_PRICE_OPTIONS,
} from "./options";

export const DEBOUNCE_MS = 400;

type Props = {
  value: SearchCriteria;
  onChange: (patch: Partial<SearchCriteria>) => void;
  options: FilterOptions;
  locationSuggestions: string[];
  /** Pause before typed text is reported; 0 reports every keystroke (staged mobile sheet). */
  debounceMs?: number;
};

const str = (n: number | undefined) => (n === undefined ? "" : String(n));

/**
 * Text/number input that keeps its own value and reports changes after a pause in typing
 * (immediately when debounceMs is 0). It follows `value` when that changes from outside
 * (e.g. Clear all), except while the user has an uncommitted edit.
 */
function DebouncedInput({
  label,
  value,
  onCommit,
  debounceMs,
  type = "text",
  list,
  placeholder,
  inputMode,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => void;
  debounceMs: number;
  type?: "text" | "number";
  list?: string;
  placeholder?: string;
  inputMode?: "numeric";
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const [prevValue, setPrevValue] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commit = useRef(onCommit);

  // Follow outside changes to `value` (React's "adjust state when a prop changes" pattern).
  if (value !== prevValue) {
    setPrevValue(value);
    if (!editing) setDraft(value);
  }

  useEffect(() => {
    commit.current = onCommit;
  }, [onCommit]);
  useEffect(() => () => clearTimeout(timer.current), []);

  function onInput(next: string) {
    setDraft(next);
    clearTimeout(timer.current);
    if (debounceMs <= 0) {
      commit.current(next);
      return;
    }
    setEditing(true);
    timer.current = setTimeout(() => {
      setEditing(false);
      commit.current(next);
    }, debounceMs);
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-charcoal">
        {label}
      </label>
      <input
        id={id}
        type={type}
        list={list}
        min={type === "number" ? 0 : undefined}
        inputMode={inputMode}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => onInput(e.target.value)}
        className="min-h-11 rounded-lg border border-border bg-white px-3 text-charcoal placeholder:text-gray-500"
      />
    </div>
  );
}

function CheckboxGroup<T extends string>({
  legend,
  all,
  selected,
  label,
  onChange,
}: {
  legend: string;
  all: T[];
  selected: T[];
  label: (v: T) => string;
  onChange: (next: T[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium text-charcoal">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {all.map((v) => {
          const checked = selected.includes(v);
          return (
            <label
              key={v}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm has-[:checked]:border-navy-900 has-[:checked]:bg-navy-900 has-[:checked]:text-white"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={() => {
                  const wanted = new Set(checked ? selected.filter((s) => s !== v) : [...selected, v]);
                  onChange(all.filter((a) => wanted.has(a))); // keep the provider's (spec) order
                }}
              />
              {label(v)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Every search filter the provider supports. Stateless apart from debounced text inputs. */
export function FilterControls({ value: c, onChange, options, locationSuggestions, debounceMs = DEBOUNCE_MS }: Props) {
  const listId = useId();
  const s = options.supports;
  const selectNumber = (key: keyof SearchCriteria) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    onChange({ [key]: toNumber(e.target.value) });

  const cityName = options.cities.find((city) => city.slug === c.city)?.name;

  return (
    <div className="flex flex-col gap-5">
      {cityName && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">City:</span>
          <button
            type="button"
            onClick={() => onChange({ city: undefined })}
            aria-label={`Remove city: ${cityName}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy-900 px-4 font-semibold text-white"
          >
            {cityName} <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
        <div className="sm:col-span-2 lg:col-span-1">
          <DebouncedInput
            debounceMs={debounceMs}
            label="Location"
            value={c.q ?? ""}
            list={listId}
            placeholder={s.address ? "City, ZIP, address, or neighborhood" : "City or ZIP"}
            onCommit={(q) => onChange({ q: q.trim() || undefined })}
          />
          <datalist id={listId}>
            {locationSuggestions.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </div>
        <Select label="Min price" options={MIN_PRICE_OPTIONS} value={str(c.minPrice)} onChange={selectNumber("minPrice")} />
        <Select label="Max price" options={MAX_PRICE_OPTIONS} value={str(c.maxPrice)} onChange={selectNumber("maxPrice")} />
        <Select label="Bedrooms" options={BED_OPTIONS} value={str(c.minBeds)} onChange={selectNumber("minBeds")} />
        <Select label="Bathrooms" options={BATH_OPTIONS} value={str(c.minBaths)} onChange={selectNumber("minBaths")} />
      </div>

      <CheckboxGroup<PropertyType>
        legend="Property type"
        all={options.propertyTypes}
        selected={c.propertyTypes ?? []}
        label={formatPropertyType}
        onChange={(propertyTypes) => onChange({ propertyTypes })}
      />

      <details className="group rounded-[var(--radius-card)] border border-border p-4 open:pb-5">
        <summary className="cursor-pointer list-none text-sm font-semibold text-navy-900">
          <span className="group-open:hidden">More filters ▾</span>
          <span className="hidden group-open:inline">Fewer filters ▴</span>
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <DebouncedInput debounceMs={debounceMs} label="Minimum square footage" type="number" inputMode="numeric" value={str(c.minSqft)} onCommit={(v) => onChange({ minSqft: toNumber(v) })} />
          <DebouncedInput debounceMs={debounceMs} label="Maximum square footage" type="number" inputMode="numeric" value={str(c.maxSqft)} onCommit={(v) => onChange({ maxSqft: toNumber(v) })} />
          {s.lotSize && (
            <Select label="Lot size (min acres)" options={LOT_OPTIONS} value={str(c.minLotAcres)} onChange={selectNumber("minLotAcres")} />
          )}
          {s.yearBuilt && (
            <>
              <DebouncedInput debounceMs={debounceMs} label="Year built (from)" type="number" inputMode="numeric" value={str(c.minYearBuilt)} onCommit={(v) => onChange({ minYearBuilt: toNumber(v) })} />
              <DebouncedInput debounceMs={debounceMs} label="Year built (to)" type="number" inputMode="numeric" value={str(c.maxYearBuilt)} onCommit={(v) => onChange({ maxYearBuilt: toNumber(v) })} />
            </>
          )}
          {s.garage && <Select label="Garage" options={GARAGE_OPTIONS} value={str(c.minGarage)} onChange={selectNumber("minGarage")} />}
          {s.hoa && <Select label="HOA fee (max / month)" options={HOA_OPTIONS} value={str(c.maxHoa)} onChange={selectNumber("maxHoa")} />}
          {s.daysOnMarket && (
            <Select label="Days on market (max)" options={DOM_OPTIONS} value={str(c.maxDaysOnMarket)} onChange={selectNumber("maxDaysOnMarket")} />
          )}
          {s.newConstruction && (
            <label className="flex min-h-11 items-center gap-3 self-end text-sm font-medium">
              <input
                type="checkbox"
                className="h-5 w-5 accent-navy-900"
                checked={c.newConstruction === true}
                onChange={(e) => onChange({ newConstruction: e.target.checked || undefined })}
              />
              New construction
            </label>
          )}
        </div>
        <div className="mt-4">
          <CheckboxGroup<ListingStatus>
            legend="Listing status"
            all={options.statuses}
            selected={c.statuses ?? ["active"]}
            label={formatStatus}
            onChange={(statuses) => onChange({ statuses })}
          />
        </div>
      </details>
    </div>
  );
}
