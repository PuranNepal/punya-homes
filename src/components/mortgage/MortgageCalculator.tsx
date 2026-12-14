"use client";

import { useId, useState, type ReactNode } from "react";
import { Select } from "@/components/ui/Select";
import {
  calculateMortgage,
  MORTGAGE_DEFAULTS,
  MORTGAGE_INSURANCE_THRESHOLD_PERCENT,
  mortgageInputSchema,
  parseMoneyInput,
  type MortgageBreakdown,
  type MortgageInput,
} from "@/domain/mortgage";
import { BreakdownBar } from "./BreakdownBar";

export const DISCLAIMER =
  "Estimates only. This is not a loan offer, pre-approval, or financing commitment. Consult a licensed lender for actual terms.";
const RATE_NOTE =
  "Example rate only, not a current market rate. Enter the rate a lender quotes you.";

type Mode = "amount" | "percent";
type Field = "price" | "down" | "rate" | "term" | "tax" | "insurance" | "hoa" | "mi";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const dollars = (n: number) => Math.round(n).toLocaleString("en-US");
const percent = (n: number) => String(Math.round(n * 100) / 100);

const RANGE_MESSAGE: Record<Field, string> = {
  price: "Enter a price up to $100,000,000.",
  down: "Enter a valid down payment.",
  rate: "Enter a rate from 0 to 30%.",
  term: "Enter a term from 1 to 40 years.",
  tax: "Enter an amount up to $1,000,000.",
  insurance: "Enter an amount up to $1,000,000.",
  hoa: "Enter an amount up to $1,000,000.",
  mi: "Enter an amount up to $1,000,000.",
};
const FIELD_OF: Record<keyof MortgageInput, Field> = {
  price: "price",
  down: "down",
  ratePercent: "rate",
  termYears: "term",
  propertyTax: "tax",
  insuranceAnnual: "insurance",
  hoaMonthly: "hoa",
  mortgageInsurance: "mi",
};

type State = {
  price: string;
  down: string;
  downMode: Mode;
  rate: string;
  term: "15" | "20" | "30" | "custom";
  customYears: string;
  tax: string;
  taxMode: Mode;
  insurance: string;
  hoa: string;
  mi: string;
  miMode: Mode;
};

function initialState(price: number): State {
  const d = MORTGAGE_DEFAULTS;
  return {
    price: dollars(price),
    down: percent(d.down.value),
    downMode: "percent",
    rate: String(d.ratePercent),
    term: "30",
    customYears: "30",
    tax: percent(d.propertyTax.value),
    taxMode: "percent",
    insurance: dollars(d.insuranceAnnual),
    hoa: dollars(d.hoaMonthly),
    mi: percent(d.mortgageInsurance.value),
    miMode: "percent",
  };
}

type Evaluation = {
  result: MortgageBreakdown | null;
  errors: Partial<Record<Field, string>>;
  miShown: boolean;
};

/** Parses every field, validates the whole input, and computes the estimate only when all of it is valid. */
function evaluate(s: State): Evaluation {
  const errors: Partial<Record<Field, string>> = {};
  const read = (field: Field, raw: string) => {
    const v = parseMoneyInput(raw);
    if (v === null)
      errors[field] = field === "price" ? "Please enter a home price." : "Please enter a number.";
    return v ?? 0;
  };
  const input: MortgageInput = {
    price: read("price", s.price),
    down: { mode: s.downMode, value: read("down", s.down) },
    ratePercent: read("rate", s.rate),
    termYears: s.term === "custom" ? read("term", s.customYears) : Number(s.term),
    propertyTax: { mode: s.taxMode, value: read("tax", s.tax) },
    insuranceAnnual: read("insurance", s.insurance),
    hoaMonthly: read("hoa", s.hoa),
    mortgageInsurance: { mode: s.miMode, value: 0 },
  };
  // Mortgage insurance is only asked for when the down payment is under 20%.
  const downPercent =
    input.price > 0
      ? input.down.mode === "percent"
        ? input.down.value
        : (input.down.value / input.price) * 100
      : 100;
  const miShown =
    !errors.price && !errors.down && downPercent < MORTGAGE_INSURANCE_THRESHOLD_PERCENT;
  if (miShown) input.mortgageInsurance.value = read("mi", s.mi);

  const parsed = mortgageInputSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = FIELD_OF[issue.path[0] as keyof MortgageInput];
      if (field && !errors[field])
        errors[field] = issue.code === "custom" ? issue.message : RANGE_MESSAGE[field];
    }
  }
  if (input.price === 0 && !errors.price) errors.price = "Please enter a home price.";
  const ok = Object.keys(errors).length === 0;
  return { result: ok ? calculateMortgage(input) : null, errors, miShown };
}

function UnitToggle({
  label,
  mode,
  onChange,
}: {
  label: string;
  mode: Mode;
  onChange: (mode: Mode) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex gap-1">
      <legend className="sr-only">{label} unit</legend>
      {(["amount", "percent"] as const).map((m) => (
        <label
          key={m}
          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-border px-3 text-sm font-semibold has-[:checked]:border-navy-900 has-[:checked]:bg-navy-900 has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-gold-500"
        >
          <input
            type="radio"
            name={name}
            value={m}
            checked={mode === m}
            onChange={() => onChange(m)}
            aria-label={`${label} in ${m === "amount" ? "dollars" : "percent"}`}
            className="sr-only"
          />
          <span aria-hidden="true">{m === "amount" ? "$" : "%"}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function MortgageCalculator({ initialPrice }: { initialPrice: number }) {
  const [s, setS] = useState<State>(() => initialState(initialPrice));
  const { result, errors, miShown } = evaluate(s);
  const ids = useId();
  const set = (patch: Partial<State>) => setS((prev) => ({ ...prev, ...patch }));

  const priceNow = parseMoneyInput(s.price);
  /** Switching $ ↔ % keeps the same amount when the current values allow it. */
  const switchDown = (mode: Mode) => {
    if (mode === s.downMode) return;
    const v = parseMoneyInput(s.down);
    if (v === null || !priceNow) return set({ downMode: mode });
    set({
      downMode: mode,
      down: mode === "amount" ? dollars((priceNow * v) / 100) : percent((v / priceNow) * 100),
    });
  };
  const switchTax = (mode: Mode) => {
    if (mode === s.taxMode) return;
    const v = parseMoneyInput(s.tax);
    if (v === null || !priceNow) return set({ taxMode: mode });
    set({
      taxMode: mode,
      tax: mode === "amount" ? dollars((priceNow * v) / 100) : percent((v / priceNow) * 100),
    });
  };
  const switchMi = (mode: Mode) => {
    if (mode === s.miMode) return;
    const v = parseMoneyInput(s.mi);
    const loan = result?.loanAmount;
    if (v === null || !loan) return set({ miMode: mode });
    set({
      miMode: mode,
      mi: mode === "amount" ? dollars((loan * v) / 100 / 12) : percent(((v * 12) / loan) * 100),
    });
  };

  const field = (
    key: Field,
    label: string,
    value: string,
    onChange: (v: string) => void,
    help?: string,
    addon?: ReactNode,
  ) => {
    const inputId = `${ids}-${key}`;
    const errId = `${inputId}-err`;
    const helpId = `${inputId}-help`;
    const describedBy =
      [help ? helpId : null, errors[key] ? errId : null].filter(Boolean).join(" ") || undefined;
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="text-sm font-medium text-charcoal">
          {label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={value}
            inputMode="decimal"
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={errors[key] ? true : undefined}
            aria-describedby={describedBy}
            className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-white px-3 text-charcoal aria-[invalid=true]:border-red-700"
          />
          {addon}
        </div>
        {help && (
          <p id={helpId} className="text-sm text-charcoal/80">
            {help}
          </p>
        )}
        {errors[key] && (
          <p id={errId} className="text-sm font-medium text-red-700">
            {errors[key]}
          </p>
        )}
      </div>
    );
  };

  const rows: { label: string; amount: number | undefined; show: boolean }[] = [
    { label: "Estimated principal and interest", amount: result?.principalAndInterest, show: true },
    { label: "Estimated property tax", amount: result?.propertyTax, show: true },
    { label: "Estimated homeowners insurance", amount: result?.insurance, show: true },
    { label: "Estimated HOA dues", amount: result?.hoa, show: true },
    { label: "Estimated mortgage insurance", amount: result?.mortgageInsurance, show: miShown },
  ];
  const show = (n: number | undefined) => (n === undefined ? "—" : usd.format(n));

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <form className="grid gap-5 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()} noValidate>
        {field("price", "Home price", s.price, (v) => set({ price: v }))}
        {field(
          "down",
          "Down payment",
          s.down,
          (v) => set({ down: v }),
          undefined,
          <UnitToggle label="Down payment" mode={s.downMode} onChange={switchDown} />,
        )}
        {field("rate", "Interest rate", s.rate, (v) => set({ rate: v }), RATE_NOTE)}
        <div className="flex flex-col gap-3">
          <Select
            label="Loan term"
            value={s.term}
            onChange={(e) => set({ term: e.target.value as State["term"] })}
            options={[
              { value: "30", label: "30 years" },
              { value: "20", label: "20 years" },
              { value: "15", label: "15 years" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {s.term === "custom" &&
            field("term", "Years", s.customYears, (v) => set({ customYears: v }))}
        </div>
        {field(
          "tax",
          "Property tax",
          s.tax,
          (v) => set({ tax: v }),
          s.taxMode === "percent" ? "Per year, % of the price" : "Per year",
          <UnitToggle label="Property tax" mode={s.taxMode} onChange={switchTax} />,
        )}
        {field(
          "insurance",
          "Homeowners insurance",
          s.insurance,
          (v) => set({ insurance: v }),
          "Per year",
        )}
        {field("hoa", "HOA dues", s.hoa, (v) => set({ hoa: v }), "Per month")}
        {miShown &&
          field(
            "mi",
            "Mortgage insurance",
            s.mi,
            (v) => set({ mi: v }),
            s.miMode === "percent"
              ? "Often required with less than 20% down. Per year, % of the loan"
              : "Often required with less than 20% down. Per month",
            <UnitToggle label="Mortgage insurance" mode={s.miMode} onChange={switchMi} />,
          )}
      </form>

      <section
        aria-label="Estimated monthly payment"
        aria-live="polite"
        className="h-fit rounded-[var(--radius-card)] border border-border bg-surface-muted p-6"
      >
        <h2 className="text-sm font-semibold uppercase tracking-widest text-gold-700">
          Estimated monthly payment
        </h2>
        <p data-testid="mortgage-total" className="mt-2 text-4xl font-semibold text-navy-900">
          {show(result?.total)}
        </p>
        <div className="mt-4">
          {result && (
            <BreakdownBar
              parts={rows
                .filter((r) => r.show)
                .map((r) => ({ label: r.label, amount: r.amount ?? 0 }))}
            />
          )}
        </div>
        <dl className="mt-4 flex flex-col gap-2">
          {rows
            .filter((r) => r.show)
            .map((r) => (
              <div key={r.label} className="flex justify-between gap-4 text-sm">
                <dt>{r.label}</dt>
                <dd className="font-semibold">{show(r.amount)}</dd>
              </div>
            ))}
        </dl>
        {result && (
          <p className="mt-4 text-sm text-charcoal/80">
            Estimated loan amount {usd.format(result.loanAmount)} with{" "}
            {usd.format(result.downPaymentAmount)} down.
          </p>
        )}
        <p className="mt-4 text-xs text-charcoal/80">{DISCLAIMER}</p>
      </section>
    </div>
  );
}
