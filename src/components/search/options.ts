import type { SelectOption } from "@/components/ui/Select";

const PRICE_STEPS = [
  ...Array.from({ length: 10 }, (_, i) => (i + 1) * 100_000),
  1_250_000,
  1_500_000,
  2_000_000,
  3_000_000,
];
const priceLabel = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toString()}M` : `$${n / 1000}k`);

export const MIN_PRICE_OPTIONS: SelectOption[] = [
  { value: "", label: "No min" },
  ...PRICE_STEPS.map((n) => ({ value: String(n), label: priceLabel(n) })),
];
export const MAX_PRICE_OPTIONS: SelectOption[] = [
  { value: "", label: "No max" },
  ...PRICE_STEPS.map((n) => ({ value: String(n), label: n === 3_000_000 ? "$3M+" : priceLabel(n) })),
];
const plus = (values: number[]): SelectOption[] => [
  { value: "", label: "Any" },
  ...values.map((n) => ({ value: String(n), label: `${n}+` })),
];
export const BED_OPTIONS = plus([1, 2, 3, 4, 5]);
export const BATH_OPTIONS = plus([1, 2, 3, 4]);
export const GARAGE_OPTIONS = plus([1, 2, 3]);
export const LOT_OPTIONS: SelectOption[] = [
  { value: "", label: "Any" },
  ...[0.25, 0.5, 1, 2, 5, 10].map((n) => ({ value: String(n), label: `${n}+ acres` })),
];
export const HOA_OPTIONS: SelectOption[] = [
  { value: "", label: "Any" },
  { value: "0", label: "No HOA" },
  ...[100, 200, 300, 500].map((n) => ({ value: String(n), label: `Up to $${n}` })),
];
export const DOM_OPTIONS: SelectOption[] = [
  { value: "", label: "Any" },
  ...[1, 7, 14, 30, 90].map((n) => ({ value: String(n), label: n === 1 ? "1 day" : `${n} days` })),
];
