import { z } from "zod";

/** Monthly payment estimates. Pure: shared by the calculator UI and its tests. */
export type AmountOrPercent = { mode: "amount" | "percent"; value: number };

export type MortgageInput = {
  price: number;
  /** Amount in $, or % of the price. */
  down: AmountOrPercent;
  /** Annual interest rate, in percent. */
  ratePercent: number;
  termYears: number;
  /** Annual $, or annual % of the price. */
  propertyTax: AmountOrPercent;
  insuranceAnnual: number;
  hoaMonthly: number;
  /** "amount" = monthly $; "percent" = annual % of the loan. */
  mortgageInsurance: AmountOrPercent;
};

export type MortgageBreakdown = {
  loanAmount: number;
  downPaymentAmount: number;
  downPaymentPercent: number;
  /** Monthly amounts, rounded to cents. */
  principalAndInterest: number;
  propertyTax: number;
  insurance: number;
  hoa: number;
  mortgageInsurance: number;
  total: number;
  /** Mortgage insurance is only suggested when the down payment is under 20%. */
  mortgageInsuranceApplies: boolean;
};

/** Example values only. The rate is a neutral placeholder, never a current market rate. */
export const MORTGAGE_DEFAULTS: MortgageInput = {
  price: 400_000,
  down: { mode: "percent", value: 20 },
  ratePercent: 6.5,
  termYears: 30,
  propertyTax: { mode: "percent", value: 0.7 },
  insuranceAnnual: 1800,
  hoaMonthly: 0,
  mortgageInsurance: { mode: "percent", value: 0.5 },
};

export const MORTGAGE_INSURANCE_THRESHOLD_PERCENT = 20;

const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const money = num(0, 1_000_000);
const amountOrPercent = z.object({ mode: z.enum(["amount", "percent"]), value: num(0, 1_000_000) });

export const mortgageInputSchema: z.ZodType<MortgageInput> = z
  .object({
    price: num(0, 100_000_000),
    down: z.object({ mode: z.enum(["amount", "percent"]), value: num(0, 100_000_000) }),
    ratePercent: num(0, 30),
    termYears: num(1, 40),
    propertyTax: amountOrPercent,
    insuranceAnnual: money,
    hoaMonthly: money,
    mortgageInsurance: amountOrPercent,
  })
  .superRefine((v, ctx) => {
    const tooBig = v.down.mode === "percent" ? v.down.value > 100 : v.down.value > v.price;
    if (tooBig) ctx.addIssue({ code: "custom", path: ["down"], message: "Down payment can't be more than the home price." });
    if (v.propertyTax.mode === "percent" && v.propertyTax.value > 100) {
      ctx.addIssue({ code: "custom", path: ["propertyTax"], message: "Enter a percentage from 0 to 100." });
    }
    if (v.mortgageInsurance.mode === "percent" && v.mortgageInsurance.value > 100) {
      ctx.addIssue({ code: "custom", path: ["mortgageInsurance"], message: "Enter a percentage from 0 to 100." });
    }
  });

const cents = (x: number) => Math.round(x * 100) / 100;

export function calculateMortgage(input: MortgageInput): MortgageBreakdown {
  const downAmount = Math.min(
    input.price,
    input.down.mode === "percent" ? (input.price * input.down.value) / 100 : input.down.value,
  );
  const downPercent = input.price > 0 ? (downAmount / input.price) * 100 : 100;
  const loan = Math.max(0, input.price - downAmount);
  const n = Math.round(input.termYears * 12);
  const r = input.ratePercent / 100 / 12;
  // 1 - (1 + r)^-n, computed with expm1/log1p so a tiny positive rate never divides by zero.
  const pi = loan === 0 ? 0 : r === 0 ? loan / n : (loan * r) / -Math.expm1(-n * Math.log1p(r));

  const tax = input.propertyTax.mode === "percent" ? (input.price * input.propertyTax.value) / 100 / 12 : input.propertyTax.value / 12;
  const miApplies = loan > 0 && downPercent < MORTGAGE_INSURANCE_THRESHOLD_PERCENT;
  const mi = !miApplies
    ? 0
    : input.mortgageInsurance.mode === "percent"
      ? (loan * input.mortgageInsurance.value) / 100 / 12
      : input.mortgageInsurance.value;

  const parts = {
    principalAndInterest: cents(pi),
    propertyTax: cents(tax),
    insurance: cents(input.insuranceAnnual / 12),
    hoa: cents(input.hoaMonthly),
    mortgageInsurance: cents(mi),
  };
  const total = cents(parts.principalAndInterest + parts.propertyTax + parts.insurance + parts.hoa + parts.mortgageInsurance);
  return {
    loanAmount: cents(loan),
    downPaymentAmount: cents(downAmount),
    downPaymentPercent: Math.round(downPercent * 100) / 100,
    ...parts,
    total,
    mortgageInsuranceApplies: miApplies,
  };
}

/** "$1,200.50" → 1200.5. Empty, negative, exponent or otherwise non-numeric text → null. */
export function parseMoneyInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
